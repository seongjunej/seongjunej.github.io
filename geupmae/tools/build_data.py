#!/usr/bin/env python3
"""국토부 아파트 매매 실거래가(RTMSDataSvcAptTradeDev)를 모아 급매 레이더용 JSON을 만든다.

  RTMS_KEY=<공공데이터포털 인증키> python3 geupmae/tools/build_data.py [--months 6] [--refresh 3] [--only 11680,11650]

결과
  geupmae/data/index.json       시군구 목록 + 단지 목록(자동완성용)
  geupmae/data/sgg/<코드>.json   시군구별 단지·거래 내역

이미 받은 달은 sgg 파일에서 재사용하고, 최근 --refresh 개월(신고 기한 30일 때문에 계속 바뀜)만 다시 받는다.
"""
import argparse, json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from xml.etree import ElementTree as ET

sys.path.insert(0, os.path.dirname(__file__))
from sgg import SGG  # noqa: E402

URL = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev'
OUT = os.path.join(os.path.dirname(__file__), '..', 'data')


def months_back(n, today=None):
    t = today or date.today()
    y, m = t.year, t.month
    out = []
    for _ in range(n + 1):  # 이번 달(진행 중) 포함
        out.append(f'{y}{m:02d}')
        m -= 1
        if not m: y, m = y - 1, 12
    return out[::-1]


def fetch(key, code, ym):
    rows, page = [], 1
    while True:
        q = urllib.parse.urlencode({'serviceKey': key, 'LAWD_CD': code, 'DEAL_YMD': ym, 'pageNo': page, 'numOfRows': 1000})
        for attempt in range(6):
            try:
                x = urllib.request.urlopen(f'{URL}?{q}', timeout=60).read()
                root = ET.fromstring(x)
                rc = root.findtext('header/resultCode')
                if rc not in ('000', '00'):
                    raise RuntimeError(f'{code} {ym}: {rc} {root.findtext("header/resultMsg")}')
                break
            except RuntimeError:
                raise
            except Exception as e:  # 연결 끊김, 깨진 응답 → 잠시 후 다시
                if attempt == 5: raise RuntimeError(f'{code} {ym}: {e}')
                time.sleep(1.5 * (attempt + 1))
        items = root.findall('body/items/item')
        for it in items:
            g = lambda k: (it.findtext(k) or '').strip()
            if g('cdealType'):  # 해제된 거래
                continue
            try:
                rows.append({
                    'seq': g('aptSeq'), 'name': g('aptNm'), 'dong': g('umdNm'), 'built': int(g('buildYear') or 0),
                    'd': f"{int(g('dealYear'))%100:02d}{int(g('dealMonth')):02d}{int(g('dealDay')):02d}",
                    'a': round(float(g('excluUseAr')), 2), 'f': int(g('floor') or 0),
                    'p': int(g('dealAmount').replace(',', '')), 'direct': g('dealingGbn') == '직거래',
                })
            except ValueError:
                continue
        total = int(root.findtext('body/totalCount') or 0)
        if page * 1000 >= total: return rows
        page += 1


def load_existing(code):
    try:
        with open(os.path.join(OUT, 'sgg', f'{code}.json'), encoding='utf-8') as fp:
            return json.load(fp)
    except FileNotFoundError:
        return None


def build_sgg(key, code, months, refresh):
    old = load_existing(code)
    keep = set(months[:-refresh]) if refresh < len(months) else set()
    deals_by_month = {}
    if old:
        for seq, cx in old['cx'].items():
            for d in cx['deals']:
                ym = '20' + str(d[0])[:4]
                if ym in keep:
                    deals_by_month.setdefault(ym, []).append({'seq': seq, 'name': cx['name'], 'dong': cx['dong'], 'built': cx['built'], 'd': str(d[0]), 'a': d[1] / 100, 'f': d[2], 'p': d[3], 'direct': bool(d[4]) if len(d) > 4 else False})
    for ym in months:
        if ym in keep and ym in deals_by_month: continue
        deals_by_month[ym] = fetch(key, code, ym)
    cx = {}
    for ym in months:
        for r in deals_by_month.get(ym, []):
            c = cx.setdefault(r['seq'], {'name': r['name'], 'dong': r['dong'], 'built': r['built'], 'deals': []})
            c['name'], c['dong'] = r['name'], r['dong']  # 최신 이름으로
            c['deals'].append([int(r['d']), round(r['a'] * 100), r['f'], r['p']] + ([1] if r['direct'] else []))
    for c in cx.values(): c['deals'].sort()
    return cx


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--months', type=int, default=6)
    ap.add_argument('--refresh', type=int, default=3)
    ap.add_argument('--only', default='')
    ap.add_argument('--workers', type=int, default=3)
    ap.add_argument('--index-only', action='store_true', help='받지 않고 있는 sgg 파일로 index.json만 다시 만든다')
    args = ap.parse_args()
    months = months_back(args.months)
    if args.index_only:
        write_index(months); return
    key = os.environ.get('RTMS_KEY')
    if not key: sys.exit('RTMS_KEY 환경변수가 필요합니다')
    codes = [c for c in SGG if not args.only or c in args.only.split(',')]
    os.makedirs(os.path.join(OUT, 'sgg'), exist_ok=True)

    failed = []
    def job(code):
        try:
            cx = build_sgg(key, code, months, args.refresh)
        except Exception as e:
            failed.append(code); print('실패', code, e, file=sys.stderr); return
        with open(os.path.join(OUT, 'sgg', f'{code}.json'), 'w', encoding='utf-8') as fp:
            json.dump({'code': code, 'months': months, 'cx': cx}, fp, ensure_ascii=False, separators=(',', ':'))
        print(code, SGG[code], len(cx), '단지', sum(len(c['deals']) for c in cx.values()), '건', flush=True)
    with ThreadPoolExecutor(args.workers) as ex:
        list(ex.map(job, codes))

    n = write_index(months)
    print('단지', n, '실패', failed)
    if failed: sys.exit(1)


def write_index(months):
    # 색인: 단지마다 [seq, 이름, 시군구코드, 동, 준공년도, 거래수]
    index_cx = []
    for code in SGG:
        d = load_existing(code)
        if not d: continue
        for seq, c in d['cx'].items():
            index_cx.append([seq, c['name'], code, c['dong'], c['built'], len(c['deals'])])
    index = {'built': date.today().isoformat(), 'months': months, 'sgg': {k: [v[0], v[1], v[2]] for k, v in SGG.items()}, 'cx': index_cx}
    with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8') as fp:
        json.dump(index, fp, ensure_ascii=False, separators=(',', ':'))
    return len(index_cx)


if __name__ == '__main__':
    main()
