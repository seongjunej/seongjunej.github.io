#!/usr/bin/env python3
"""급매 레이더용 네이버 부동산 매물 수집기. 본인 PC에서, 개인 참고용으로만 쓰세요.

  python3 geupmae/tools/naver_listings.py serve            # 앱을 http://localhost:8000/geupmae/ 로 열고, 앱에서 '매물 불러오기' 버튼 사용
  python3 geupmae/tools/naver_listings.py collect 은마      # 단지 이름(또는 실거래 단지코드 11680-218)으로 한 단지 수집
  python3 geupmae/tools/naver_listings.py collect --sgg 11680 --dong 대치동   # 한 동의 단지들 수집
  python3 geupmae/tools/naver_listings.py export           # DB → 앱이 읽는 JSON 다시 만들기

모은 매물은 geupmae/local/ 에만 쌓인다 (listings.db + listings.json).
이 폴더는 .gitignore 에 있어서 공개 저장소(깃허브 페이지)로 올라가지 않는다.
네이버 약관은 자동 수집을 금지하므로, 수집한 데이터를 다른 곳에 공개하지 말 것.

예의 지키기: 요청 사이 DELAY초 쉬고, 단지 하나에 최대 MAX_PAGES쪽, 동 하나에 최대 MAX_COMPLEXES단지.
네이버가 막으면(401/403/429, 빈 응답) 우회하지 않고 멈춘다.
외부 패키지 없이 파이썬 표준 라이브러리만 쓴다.
"""
import argparse, gzip, json, os, re, sqlite3, sys, threading, time, urllib.parse, urllib.request, webbrowser
from datetime import date, datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
APP = os.path.join(ROOT, 'geupmae')
LOCAL = os.path.join(APP, 'local')
DB_PATH = os.path.join(LOCAL, 'listings.db')
JSON_PATH = os.path.join(LOCAL, 'listings.json')
BASE = os.environ.get('NAVER_BASE', 'https://new.land.naver.com')
DELAY = float(os.environ.get('NAVER_DELAY', '1.5'))
MAX_PAGES = 20
MAX_COMPLEXES = 40
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1'


class Blocked(Exception):
    """네이버가 요청을 거절함 — 더 시도하지 않는다."""


# ───────── 네이버 호출 ─────────
_last = [0.0]
def get_json(path, params, referer):
    wait = _last[0] + DELAY - time.time()
    if wait > 0: time.sleep(wait)
    url = f'{BASE}{path}?{urllib.parse.urlencode(params)}'
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json', 'Accept-Encoding': 'gzip', 'Referer': referer})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            body = r.read()
            if r.headers.get('Content-Encoding') == 'gzip': body = gzip.decompress(body)
    except urllib.error.HTTPError as e:
        if e.code in (401, 403, 429):
            raise Blocked(f'네이버가 요청을 거절했어요 (HTTP {e.code}). 잠시 뒤에 다시 하거나 수집 간격을 늘려 주세요.')
        raise
    except (urllib.error.URLError, ConnectionError, TimeoutError) as e:
        raise Blocked(f'네이버에 연결하지 못했어요 ({e}). 클라우드·회사망에서는 막힐 수 있어요. 집 PC에서 돌려 주세요.')
    finally:
        _last[0] = time.time()
    try:
        return json.loads(body)
    except ValueError:
        raise Blocked('네이버가 JSON이 아닌 응답을 줬어요 (차단 페이지일 수 있어요).')


def region_dongs(sgg):
    j = get_json('/api/regions/list', {'cortarNo': sgg + '00000'}, f'{BASE}/complexes')
    return [(r['cortarNo'], r['cortarName']) for r in j.get('regionList', [])]


def dong_complexes(cortar_no):
    j = get_json('/api/regions/complexes', {'cortarNo': cortar_no, 'realEstateType': 'APT:ABYG:JGC:PRE', 'order': ''}, f'{BASE}/complexes')
    return [(str(c['complexNo']), c['complexName']) for c in j.get('complexList', [])]


def fetch_articles(complex_no, raw_sink=None):
    out = []
    for page in range(1, MAX_PAGES + 1):
        j = get_json(f'/api/articles/complex/{complex_no}',
                     {'realEstateType': 'APT:ABYG:JGC:PRE', 'tradeType': 'A1', 'page': page, 'complexNo': complex_no, 'order': 'rank'},
                     f'{BASE}/complexes/{complex_no}')
        if raw_sink: raw_sink(page, j)
        arts = j.get('articleList') or []
        out.extend(arts)
        if not arts or not j.get('isMoreData'): break
    return out


# ───────── 값 다듬기 ─────────
def parse_price(s):
    """'26억 5,000' → 26.5, '9,500' → 0.95 (억 단위)"""
    s = str(s or '').replace(',', '').replace(' ', '')
    m = re.fullmatch(r'(?:(\d+)억)?(\d+)?', s)
    if not m or not (m.group(1) or m.group(2)): return None
    return int(m.group(1) or 0) + int(m.group(2) or 0) / 10000


def parse_floor(s):
    """'12/25' → (12, 25), '저/25' → (2, 25) 처럼 대략으로"""
    a, _, b = str(s or '').partition('/')
    total = int(b) if b.isdigit() else None
    if a.isdigit(): return int(a), total
    t = total or 15
    return {'저': 2, '중': max(4, round(t / 2)), '고': max(4, t - 2)}.get(a[:1], None), total


def norm(s):
    return re.sub(r'[\s()·,.\-]|아파트|단지', '', s or '').lower()


def ymd(s):
    s = str(s or '')
    return f'{s[:4]}-{s[4:6]}-{s[6:8]}' if re.fullmatch(r'\d{8}', s) else None


# ───────── 저장소 ─────────
def db():
    os.makedirs(LOCAL, exist_ok=True)
    c = sqlite3.connect(DB_PATH)
    c.executescript('''
      create table if not exists complexes(apt_seq text primary key, naver_no text, naver_name text, fetched_at text);
      create table if not exists listings(
        article_no text primary key, apt_seq text, naver_no text,
        first_seen text, last_seen text, active integer, listed_at text,
        price real, prev_price real, area_sup real, area_ex real, floor_info text, direction text,
        building text, memo text, realtor text, confirm_ymd text, raw text);
      create table if not exists price_history(article_no text, seen_at text, price real);
      create table if not exists raw_pages(fetched_at text, naver_no text, page integer, body text);
    ''')
    return c


def load_index():
    with open(os.path.join(APP, 'data', 'index.json'), encoding='utf-8') as f:
        j = json.load(f)
    return j, {c[0]: {'seq': c[0], 'name': c[1], 'sgg': c[2], 'dong': c[3]} for c in j['cx']}


def find_complex(query, cxs):
    if query in cxs: return cxs[query]
    q = norm(query)
    hits = [c for c in cxs.values() if norm(c['name']) == q] or [c for c in cxs.values() if q in norm(c['name'])]
    if not hits: raise SystemExit(f'"{query}"와 맞는 단지가 실거래 목록에 없어요.')
    if len(hits) > 1:
        for c in hits[:15]: print(f"  {c['seq']}  {c['name']}  ({c['dong']})")
        raise SystemExit('여러 단지가 맞아요. 위 단지코드로 다시 실행해 주세요.')
    return hits[0]


def match_naver(cx, naver_list):
    """실거래 단지 이름 ↔ 네이버 단지 이름"""
    n = norm(cx['name'])
    for no, name in naver_list:
        if norm(name) == n: return no, name
    for no, name in naver_list:
        m = norm(name)
        if n and m and (n in m or m in n): return no, name
    return None


_dong_cache = {}
def naver_no_for(conn, cx):
    row = conn.execute('select naver_no, naver_name from complexes where apt_seq=?', (cx['seq'],)).fetchone()
    if row and row[0]: return row
    key = (cx['sgg'], cx['dong'])
    if key not in _dong_cache:
        dongs = region_dongs(cx['sgg'])
        cortar = next((no for no, name in dongs if name == cx['dong']), None)
        _dong_cache[key] = dong_complexes(cortar) if cortar else []
    m = match_naver(cx, _dong_cache[key])
    if not m: return None
    conn.execute('insert into complexes(apt_seq, naver_no, naver_name) values(?,?,?) on conflict(apt_seq) do update set naver_no=excluded.naver_no, naver_name=excluded.naver_name', (cx['seq'], m[0], m[1]))
    conn.commit()
    return m


def collect_complex(conn, cx, log=print):
    m = naver_no_for(conn, cx)
    if not m:
        log(f"  {cx['name']}: 네이버에서 같은 단지를 못 찾았어요")
        return 0
    no, nname = m
    now = datetime.now().isoformat(timespec='seconds')
    today = date.today().isoformat()
    arts = fetch_articles(no, lambda p, j: conn.execute('insert into raw_pages values(?,?,?,?)', (now, no, p, json.dumps(j, ensure_ascii=False))))
    seen = set()
    for a in arts:
        an = str(a.get('articleNo') or '')
        price = parse_price(a.get('dealOrWarrantPrc'))
        if not an or price is None: continue
        seen.add(an)
        fields = dict(area_sup=a.get('area1'), area_ex=a.get('area2'), floor_info=a.get('floorInfo'), direction=a.get('direction'),
                      building=a.get('buildingName'), memo=a.get('articleFeatureDesc') or '', realtor=a.get('realtorName'),
                      confirm_ymd=a.get('articleConfirmYmd'), raw=json.dumps(a, ensure_ascii=False))
        old = conn.execute('select price from listings where article_no=?', (an,)).fetchone()
        if old is None:
            conn.execute('insert into listings(article_no, apt_seq, naver_no, first_seen, last_seen, active, listed_at, price, prev_price, '
                         'area_sup, area_ex, floor_info, direction, building, memo, realtor, confirm_ymd, raw) values(?,?,?,?,?,1,?,?,null,?,?,?,?,?,?,?,?,?)',
                         (an, cx['seq'], no, today, today, ymd(a.get('articleConfirmYmd')) or today, price, *fields.values()))
            conn.execute('insert into price_history values(?,?,?)', (an, today, price))
        else:
            if abs(old[0] - price) > 1e-9:
                conn.execute('update listings set prev_price=price, price=? where article_no=?', (price, an))
                conn.execute('insert into price_history values(?,?,?)', (an, today, price))
            sets = ', '.join(f'{k}=?' for k in fields)
            conn.execute(f'update listings set last_seen=?, active=1, {sets} where article_no=?', (today, *fields.values(), an))
    # 이번에 안 보인 매물은 내려간 것
    q = 'update listings set active=0 where naver_no=? and active=1'
    if seen: q += f" and article_no not in ({','.join('?' * len(seen))})"
    conn.execute(q, (no, *seen))
    conn.execute('update complexes set fetched_at=? where apt_seq=?', (now, cx['seq']))
    conn.commit()
    log(f"  {cx['name']} (네이버 {nname}): 매매 {len(seen)}건")
    return len(seen)


def export(conn):
    out = {'updated': datetime.now().isoformat(timespec='seconds'), 'complexes': {}}
    for seq, no, nname, fetched in conn.execute('select apt_seq, naver_no, naver_name, fetched_at from complexes where fetched_at is not null'):
        rows = conn.execute('select article_no, listed_at, price, prev_price, area_ex, floor_info, direction, building, memo, realtor from listings '
                            'where apt_seq=? and active=1 order by listed_at', (seq,)).fetchall()
        ls, dup = [], set()
        for an, listed, price, prev, ex, finfo, dirn, bld, memo, realtor in rows:
            key = (bld, finfo, ex, price)  # 같은 집을 여러 중개사가 올린 것은 하나로
            if key in dup: continue
            dup.add(key)
            fl, total = parse_floor(finfo)
            if ex is None or fl is None: continue
            ls.append({'id': an, 'ex': float(ex), 'dong': bld or '', 'floor': fl, 'floors': total, 'floorText': finfo,
                       'dir': dirn or '', 'price': price, 'prevPrice': prev, 'listedAt': listed, 'memo': memo or '', 'realtor': realtor or '',
                       'url': f'https://new.land.naver.com/complexes/{no}?articleNo={an}'})
        out['complexes'][seq] = {'naverNo': no, 'name': nname, 'fetchedAt': fetched, 'listings': ls}
    tmp = JSON_PATH + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False)
    os.replace(tmp, JSON_PATH)


def collect(seqs, log=print):
    _, cxs = load_index()
    conn = db()
    try:
        n = 0
        for seq in seqs[:MAX_COMPLEXES]:
            n += collect_complex(conn, cxs[seq], log)
        return n
    finally:
        export(conn)
        conn.close()


def dong_seqs(sgg, dong):
    _, cxs = load_index()
    return [c['seq'] for c in cxs.values() if c['sgg'] == sgg and c['dong'] == dong]


# ───────── 로컬 서버: 앱 + 수집 버튼 ─────────
JOB = {'running': False, 'log': [], 'error': None, 'done': 0, 'total': 0}
JOB_LOCK = threading.Lock()

def run_job(seqs):
    def log(msg):
        JOB['log'].append(msg); JOB['done'] += 1
    try:
        collect(seqs, log)
    except Blocked as e:
        JOB['error'] = str(e)
    except Exception as e:  # noqa
        JOB['error'] = f'수집 중 오류: {e}'
    finally:
        JOB['running'] = False


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def _json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(body))); self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        if self.path.startswith('/geupmae/api/status'):
            return self._json({'ok': True, **JOB})
        return super().do_GET()
    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path != '/geupmae/api/collect': return self._json({'error': 'not found'}, 404)
        if self.headers.get('Origin') not in (None, f'http://{self.headers.get("Host")}'):
            return self._json({'error': 'forbidden'}, 403)
        q = urllib.parse.parse_qs(u.query)
        seqs = q.get('seq') or (dong_seqs(q['sgg'][0], q['dong'][0]) if 'sgg' in q and 'dong' in q else [])
        if not seqs: return self._json({'error': '수집할 단지가 없어요'}, 400)
        with JOB_LOCK:
            if JOB['running']: return self._json({'error': '이미 수집 중이에요'}, 409)
            JOB.update(running=True, log=[], error=None, done=0, total=min(len(seqs), MAX_COMPLEXES))
        threading.Thread(target=run_job, args=(seqs,), daemon=True).start()
        return self._json({'started': True, 'total': JOB['total']})


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('serve'); s.add_argument('--port', type=int, default=8000); s.add_argument('--no-open', action='store_true')
    c = sub.add_parser('collect'); c.add_argument('query', nargs='?'); c.add_argument('--sgg'); c.add_argument('--dong')
    sub.add_parser('export')
    a = ap.parse_args()
    if a.cmd == 'serve':
        url = f'http://localhost:{a.port}/geupmae/'
        srv = ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
        print(f'급매 레이더: {url}  (끝내려면 Ctrl+C)')
        if not a.no_open: webbrowser.open(url)
        try: srv.serve_forever()
        except KeyboardInterrupt: pass
    elif a.cmd == 'collect':
        if a.sgg and a.dong: seqs = dong_seqs(a.sgg, a.dong)
        elif a.query: seqs = [find_complex(a.query, load_index()[1])['seq']]
        else: ap.error('단지 이름이나 --sgg/--dong 을 주세요')
        if len(seqs) > MAX_COMPLEXES: print(f'단지가 {len(seqs)}곳이라 앞의 {MAX_COMPLEXES}곳만 받아요.')
        try: print('매물', collect(seqs), '건 저장 →', JSON_PATH)
        except Blocked as e: sys.exit(str(e))
    elif a.cmd == 'export':
        conn = db(); export(conn); conn.close(); print('→', JSON_PATH)


if __name__ == '__main__':
    main()
