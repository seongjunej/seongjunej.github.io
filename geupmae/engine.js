// 매물 가져오기 + 급매 판정.
// getListings()만 바꾸면 실제 데이터로 갈아 끼울 수 있다. 지금은 단지마다, 날마다 같은 값이 나오는 샘플을 만든다.
(function () {
  const DAY = 86400000;

  function today() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  // 문자열 → 32비트 씨앗, 씨앗 → 0~1 난수열 (mulberry32)
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    let a = seed;
    const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.between = (lo, hi) => lo + r() * (hi - lo);
    r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    r.gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return r;
  }

  // 전용㎡ → 공급 평 (단지마다 다르지만 대략)
  function pyeong(ex) { return Math.round(ex * (ex <= 60 ? 1.38 : ex <= 85 ? 1.335 : 1.27) / 3.3058); }
  const roundPrice = (x) => Math.round(x * 20) / 20; // 500만원 단위
  const DIRS = ['남향', '남향', '남향', '남동향', '남서향', '동향', '서향'];
  const MEMOS = ['', '', '', '올수리', '기본형', '세안고', '입주협의', '로얄동 로얄층', '확장, 깨끗', '시스템에어컨', '조망 좋음', '역세권'];

  function makeListings(cx) {
    const t0 = today();
    const r = rng(hash(cx.id + ymd(t0)));
    const dongCount = Math.max(3, Math.min(40, Math.round(cx.units / 180)));
    const out = [];
    let seq = 0;
    for (const ex of cx.types) {
      const median = cx.base * Math.pow(ex / 84, 0.8) * (1 + r.between(-0.02, 0.02));
      const n = r.int(4, 13);
      const group = [];
      const add = (price, daysAgo, floor, memo, prev) => {
        group.push({
          id: cx.id + '-' + (++seq),
          complexId: cx.id, ex, py: pyeong(ex),
          dong: (100 + r.int(1, dongCount)) + '동',
          floor, floors: cx.floors,
          dir: r.pick(DIRS),
          price: roundPrice(price),
          prevPrice: prev ? roundPrice(prev) : null,
          listedAt: ymd(new Date(t0 - daysAgo * DAY)),
          memo,
        });
      };
      for (let i = 0; i < n; i++) {
        const floor = r.int(1, cx.floors);
        let p = median * (1 + r.gauss() * 0.03);
        if (floor <= 3) p *= 0.95;
        else if (floor >= cx.floors - 2) p *= 1.02;
        const days = r() < 0.12 ? r.int(0, 3) : r.int(4, 120);
        const prev = r() < 0.1 ? p * r.between(1.02, 1.06) : null;
        add(p, days, floor, r.pick(MEMOS), prev);
      }
      // 급매 심기: 새로 올라온 최저가 밑 매물, 오래 걸려 있는 싼 매물
      if (r() < 0.45) {
        const older = group.filter((g) => g.floor > 3).map((g) => g.price);
        if (older.length) add(Math.min(...older) * r.between(0.94, 0.985), r.int(0, 2), r.int(5, cx.floors), r.pick(['급매', '급매, 가격협의', '사정상 급매', '빠른 입주 가능']), null);
      }
      if (r() < 0.4) {
        const k = r() < 0.4 ? 2 : 1;
        for (let i = 0; i < k; i++) add(median * r.between(0.87, 0.935), r.int(10, 90), r.int(4, cx.floors - 1), r.pick(['급매', '가격조정 가능', '세안고 급매', '']), r() < 0.5 ? median * r.between(0.95, 0.99) : null);
      }
      out.push(...group);
    }
    return out;
  }

  // 데이터 출처 자리. 실제 서비스에서는 이 함수가 서버/수집 JSON에서 매물을 받아오면 된다.
  // 매물 모양: { id, complexId, ex(전용㎡), py(공급평), dong, floor, floors, dir, price(억), prevPrice, listedAt('YYYY-MM-DD'), memo }
  const cache = new Map();
  async function getListings(complexId) {
    if (!cache.has(complexId)) {
      const cx = window.COMPLEXES.find((c) => c.id === complexId);
      cache.set(complexId, cx ? makeListings(cx) : []);
    }
    return cache.get(complexId);
  }

  // ───────── 급매 판정 ─────────
  // 한 단지, 한 평형(전용면적)의 매물 묶음 안에서만 비교한다.
  //  · 신규 급매: 최근 newDays일 안에 올라온 매물인데, 그보다 먼저 올라와 있던 매물들의 최저가보다 싸다.
  //  · 저가 매물: 이미 있던 매물 중 가장 싼 k개 가운데, 나머지 매물들 중간값보다 threshold 이상 싼 것.
  //  · excludeLow면 1~3층은 비교에서 빼고 판정도 하지 않는다 (저층은 원래 싸서 급매처럼 보이기 쉬움).
  function median(a) { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function ageDays(l) { return Math.round((today() - new Date(l.listedAt + 'T00:00:00')) / DAY); }

  function analyzeGroup(listings, opt) {
    const pool = opt.excludeLow ? listings.filter((l) => l.floor > 3) : listings.slice();
    const prices = pool.map((l) => l.price);
    const stats = { count: listings.length, compared: pool.length, min: Math.min(...prices), max: Math.max(...prices), median: median(prices) };
    const hits = new Map();

    for (const l of pool) {
      const age = ageDays(l);
      if (age > opt.newDays) continue;
      const prior = pool.filter((x) => ageDays(x) > age);
      if (prior.length < 2) continue;
      const ref = Math.min(...prior.map((x) => x.price));
      if (l.price < ref) hits.set(l.id, { kind: 'new', ref, refLabel: '기존 최저가', diff: ref - l.price });
    }

    if (pool.length >= 4) {
      const rest = pool.filter((l) => !hits.has(l.id)).sort((a, b) => a.price - b.price).slice(0, opt.k);
      for (const l of rest) {
        const ref = median(pool.filter((x) => x !== l).map((x) => x.price));
        if (l.price <= ref * (1 - opt.threshold)) hits.set(l.id, { kind: 'low', ref, refLabel: '다른 매물 중간값', diff: ref - l.price });
      }
    }

    const urgent = [];
    for (const l of pool) {
      const h = hits.get(l.id);
      if (h) urgent.push({ ...l, ...h, age: ageDays(l), vsMedian: (stats.median - l.price) / stats.median });
    }
    urgent.sort((a, b) => b.vsMedian - a.vsMedian);
    return { stats, urgent, all: listings.map((l) => ({ ...l, age: ageDays(l), hit: hits.get(l.id) || null })).sort((a, b) => a.price - b.price) };
  }

  async function analyzeComplex(cx, opt) {
    const ls = await getListings(cx.id);
    const byEx = new Map();
    for (const l of ls) { if (!byEx.has(l.ex)) byEx.set(l.ex, []); byEx.get(l.ex).push(l); }
    return [...byEx.entries()].sort((a, b) => a[0] - b[0]).map(([ex, group]) => ({ cx, ex, py: pyeong(ex), ...analyzeGroup(group, opt) }));
  }

  window.Engine = { getListings, analyzeComplex, pyeong };
})();
