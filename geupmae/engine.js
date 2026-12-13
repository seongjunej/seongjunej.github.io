// 데이터 불러오기 + 급매 판정.
//  · 실거래가: data/ 아래 JSON (국토부 실거래가 공개 API를 tools/build_data.py로 모은 실제 데이터)
//  · 매물(호가): 아직 공식 출처가 없어 실거래가를 바탕으로 만든 샘플. getListings()만 바꾸면 실매물로 교체된다.
(function () {
  const DAY = 86400000;
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // ───────── 실거래 데이터 ─────────
  let index = null;
  const sggCache = new Map();
  async function loadIndex() {
    if (!index) {
      const r = await fetch('data/index.json');
      if (!r.ok) throw new Error('index.json을 불러오지 못했어요');
      const j = await r.json();
      const complexes = j.cx.map(([id, name, sgg, dong, built, n]) => {
        const [sido, city, gu] = j.sgg[sgg];
        return { id, name, sgg, dong, built, n, region: [sido, city, gu, dong].filter(Boolean) };
      });
      // 지역 나무: 시도 → (시 →) 구 → [동]
      const tree = {};
      for (const c of complexes) {
        let node = tree;
        const path = c.region.slice(0, -1);
        path.forEach((p, i) => { node = node[p] = node[p] || (i === path.length - 1 ? [] : {}); });
        if (!node.includes(c.dong)) node.push(c.dong);
      }
      const sortTree = (n) => { if (Array.isArray(n)) n.sort((a, b) => a.localeCompare(b, 'ko')); else for (const k in n) sortTree(n[k]); };
      sortTree(tree);
      index = { built: j.built, months: j.months, complexes, byId: new Map(complexes.map((c) => [c.id, c])), tree };
    }
    return index;
  }
  // 내 PC에서 네이버 매물을 모았으면 local/listings.json 이 있다 (공개 사이트에는 없음)
  let local;
  async function loadLocal(force) {
    if (local === undefined || force) {
      try { const r = await fetch('local/listings.json', { cache: 'no-store' }); local = r.ok ? await r.json() : null; }
      catch { local = null; }
    }
    return local;
  }
  async function loadSgg(code) {
    if (!sggCache.has(code)) sggCache.set(code, fetch('data/sgg/' + code + '.json').then((r) => r.ok ? r.json() : { cx: {} }));
    return sggCache.get(code);
  }

  // 전용면적이 조금씩 다른 같은 평형(84.8, 84.97…)을 한 묶음으로
  function clusterAreas(areas) {
    const s = [...new Set(areas)].sort((a, b) => a - b);
    const groups = [];
    for (const a of s) { const g = groups[groups.length - 1]; if (g && a - g.min < 1.5) g.max = a; else groups.push({ min: a, max: a }); }
    return groups.map((g) => ({ ...g, ex: Math.floor(g.min) }));
  }
  function pyeong(ex) { return Math.round(ex * (ex <= 60 ? 1.38 : ex <= 85 ? 1.335 : 1.27) / 3.3058); }

  async function getDeals(cx) {
    const d = await loadSgg(cx.sgg);
    const raw = (d.cx[cx.id] || { deals: [] }).deals;
    return raw.map(([dt, a, f, p, direct]) => {
      const s = String(dt);
      return { date: '20' + s.slice(0, 2) + '-' + s.slice(2, 4) + '-' + s.slice(4, 6), area: a / 100, floor: f, price: p / 10000, direct: !!direct };
    }).sort((x, y) => y.date.localeCompare(x.date));
  }

  // ───────── 샘플 매물 ─────────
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
  const roundPrice = (x) => Math.max(0.05, Math.round(x * 20) / 20);
  const DIRS = ['남향', '남향', '남향', '남동향', '남서향', '동향', '서향'];
  const MEMOS = ['', '', '', '올수리', '기본형', '세안고', '입주협의', '로얄동 로얄층', '확장, 깨끗', '시스템에어컨', '조망 좋음', '역세권'];

  // 한 단지·한 평형의 샘플 호가: 최근 실거래 중간값보다 조금 높은 곳에 모이도록
  function makeListings(cx, type, dealRef, maxFloor) {
    const t0 = today();
    const r = rng(hash(cx.id + ':' + type.ex + ':' + ymd(t0)));
    const center = dealRef * r.between(1.01, 1.06);
    const n = r.int(3, 11);
    const out = [];
    let seq = 0;
    const add = (price, daysAgo, floor, memo, prev) => out.push({
      id: cx.id + ':' + type.ex + ':' + (++seq), complexId: cx.id, ex: type.ex, py: pyeong(type.ex),
      dong: (100 + r.int(1, 12)) + '동', floor, floors: maxFloor, dir: r.pick(DIRS),
      price: roundPrice(price), prevPrice: prev ? roundPrice(prev) : null,
      listedAt: ymd(new Date(t0 - daysAgo * DAY)), memo, sample: true,
    });
    for (let i = 0; i < n; i++) {
      const floor = r.int(1, maxFloor);
      let p = center * (1 + r.gauss() * 0.03);
      if (floor <= 3) p *= 0.95; else if (floor >= maxFloor - 2) p *= 1.02;
      add(p, r() < 0.12 ? r.int(0, 3) : r.int(4, 120), floor, r.pick(MEMOS), r() < 0.1 ? p * r.between(1.02, 1.06) : null);
    }
    if (r() < 0.35) {
      const older = out.filter((g) => g.floor > 3).map((g) => g.price);
      if (older.length) add(Math.min(...older) * r.between(0.94, 0.985), r.int(0, 2), r.int(Math.min(4, maxFloor), maxFloor), r.pick(['급매', '급매, 가격협의', '사정상 급매', '빠른 입주 가능']), null);
    }
    if (r() < 0.3) add(center * r.between(0.87, 0.935), r.int(10, 90), r.int(Math.min(4, maxFloor), maxFloor), r.pick(['급매', '가격조정 가능', '세안고 급매', '']), r() < 0.5 ? center * r.between(0.95, 0.99) : null);
    return out;
  }

  // 매물 출처: 모은 실매물이 있으면 그것, 없으면(공개 사이트) 샘플.
  function realListings(cx, type) {
    const c = local && local.complexes[cx.id];
    if (!c) return [];
    return c.listings.filter((l) => l.ex >= type.min - 0.01 && l.ex <= type.max + 0.01)
      .map((l) => ({ ...l, complexId: cx.id, ex: type.ex, py: pyeong(type.ex), floors: l.floors || '?', real: true }));
  }

  // ───────── 급매 판정 ─────────
  // 같은 단지·같은 평형 안에서만 비교한다.
  //  · new  신규 급매: 최근 newDays일 안에 올라온 매물이 그 전부터 있던 매물들의 최저가보다 싸다.
  //  · low  저가 매물: 가장 싼 k개 가운데 나머지 매물 중간값보다 threshold 이상 싼 것.
  //  · deal 실거래 이하: 최근 실거래 중간값보다 dealThreshold 이상 싸다 (useDeals일 때, 실거래 2건 이상일 때만).
  //  · excludeLow면 1~3층은 비교·판정에서 뺀다.
  const ageDays = (l) => Math.round((today() - new Date(l.listedAt + 'T00:00:00')) / DAY);

  function analyzeGroup(listings, dealRef, opt) {
    if (!listings.length) return { stats: { count: 0, min: NaN, max: NaN, median: NaN }, urgent: [], all: [] };
    const pool = opt.excludeLow ? listings.filter((l) => l.floor > 3) : listings.slice();
    const prices = pool.map((l) => l.price);
    const all = listings.map((l) => l.price);
    const stats = { count: listings.length, min: Math.min(...all), max: Math.max(...all), median: median(prices.length ? prices : all) };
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
      for (const l of pool.filter((l) => !hits.has(l.id)).sort((a, b) => a.price - b.price).slice(0, opt.k)) {
        const ref = median(pool.filter((x) => x !== l).map((x) => x.price));
        if (l.price <= ref * (1 - opt.threshold)) hits.set(l.id, { kind: 'low', ref, refLabel: '다른 매물 중간값', diff: ref - l.price });
      }
    }
    if (opt.useDeals && dealRef) {
      for (const l of pool) {
        if (!hits.has(l.id) && l.price <= dealRef * (1 - opt.dealThreshold)) hits.set(l.id, { kind: 'deal', ref: dealRef, refLabel: '최근 실거래 중간값', diff: dealRef - l.price });
      }
    }
    const urgent = [];
    for (const l of pool) {
      const h = hits.get(l.id);
      if (h) urgent.push({ ...l, ...h, age: ageDays(l), vsMedian: (stats.median - l.price) / stats.median, vsDeal: dealRef ? (dealRef - l.price) / dealRef : null });
    }
    urgent.sort((a, b) => b.vsMedian - a.vsMedian);
    return { stats, urgent, all: listings.map((l) => ({ ...l, age: ageDays(l), hit: hits.get(l.id) || null, vsDeal: dealRef ? (dealRef - l.price) / dealRef : null })).sort((a, b) => a.price - b.price) };
  }

  // 실거래 기준값: 최근 3개월 중개거래 중간값 (3건이 안 되면 기간 전체)
  function dealBaseline(deals) {
    const brokered = deals.filter((d) => !d.direct);
    const cut = ymd(new Date(today() - 92 * DAY));
    let use = brokered.filter((d) => d.date >= cut);
    if (use.length < 3) use = brokered;
    if (!use.length) use = deals;
    return { ref: use.length ? median(use.map((d) => d.price)) : null, n: use.length, recent: use.length === brokered.filter((d) => d.date >= cut).length && use.length > 0 };
  }

  async function analyzeComplex(cx, opt) {
    const [deals] = await Promise.all([getDeals(cx), loadLocal()]);
    const realMode = !!local;
    const mine = realMode && local.complexes[cx.id];
    if (!deals.length && !mine) return [];
    const maxFloor = Math.max(5, ...deals.map((d) => d.floor));
    const types = clusterAreas(deals.map((d) => d.area).concat(mine ? mine.listings.map((l) => l.ex) : []));
    const out = [];
    for (const type of types) {
      const td = deals.filter((d) => d.area >= type.min && d.area <= type.max);
      const base = dealBaseline(td);
      const listings = realMode ? realListings(cx, type) : (base.ref ? makeListings(cx, type, base.ref, maxFloor) : []);
      out.push({ cx, ex: type.ex, py: pyeong(type.ex), deals: td, dealRef: base.ref, dealRefN: base.n, dealRecent: base.recent, ...analyzeGroup(listings, base.n >= 2 ? base.ref : null, opt) });
    }
    return out;
  }

  window.Engine = { loadIndex, loadLocal, analyzeComplex, pyeong, local: () => local };
})();
