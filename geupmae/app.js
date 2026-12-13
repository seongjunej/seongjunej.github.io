(async function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ───────── 설정 ─────────
  const DEFAULT_OPT = { newDays: 3, k: 3, threshold: 0.05, excludeLow: true, useDeals: true, dealThreshold: 0.05 };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('geupmae.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('geupmae.' + k, JSON.stringify(v)); } catch {} },
  };
  let opt = { ...DEFAULT_OPT, ...store.get('opt', {}) };
  const state = { mode: 'region', path: [], complexId: null, ...store.get('state', {}) };
  let band = 'all';
  const shown = new Map(); // 평형대별로 펼친 카드 수

  // ───────── 숫자 표기 ─────────
  function won(eok) {
    const man = Math.round(eok * 10000);
    const e = Math.floor(man / 10000), m = man % 10000;
    if (!e) return m.toLocaleString() + '만';
    return e + '억' + (m ? ' ' + m.toLocaleString() : '');
  }
  const ago = (d) => d <= 0 ? '오늘' : d === 1 ? '어제' : d + '일 전';
  const pct = (x) => (x * 100).toFixed(1).replace(/\.0$/, '') + '%';
  const md = (date) => +date.slice(5, 7) + '.' + +date.slice(8, 10);

  // ───────── 데이터 ─────────
  const out = $('#results');
  let IDX;
  try { IDX = await Engine.loadIndex(); }
  catch (e) { out.innerHTML = `<div class="empty">실거래 데이터를 불러오지 못했어요.<br><small>${esc(e.message)}</small></div>`; return; }
  const cxById = (id) => IDX.byId.get(id);

  // 내 PC에서 naver_listings.py serve 로 열었으면 수집 버튼을 쓸 수 있다
  let serverMode = false;
  try { const r = await fetch('api/status', { cache: 'no-store' }); serverMode = r.ok && (await r.json()).ok === true; } catch {}
  await Engine.loadLocal();
  function renderNotice() {
    const L = Engine.local();
    $('.notice').innerHTML = L
      ? `<b>실매물</b>: 내 PC에 모은 네이버 매물 (마지막 수집 ${esc(L.updated.slice(0, 16).replace('T', ' '))}) · <b>실거래가</b>: 국토부 (${esc(IDX.built)} 기준)`
      : `<b>실거래가</b>는 국토부 실제 데이터(${esc(IDX.built)} 기준)예요. <b>매물·호가는 샘플</b>로, 실거래가를 바탕으로 만들어 낸 값입니다.` +
        (serverMode ? ' 아래 <b>매물 불러오기</b>를 누르면 네이버 실매물로 바뀌어요.' : '');
    $('.notice').classList.toggle('real', !!L);
  }
  renderNotice();

  // ───────── 네이버 매물 수집 (로컬 서버일 때만) ─────────
  let job = null;
  async function startCollect(query, label) {
    if (job) return;
    job = { label, done: 0, total: 0, log: [], error: null };
    render();
    try {
      const r = await fetch('api/collect?' + query, { method: 'POST' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || '수집을 시작하지 못했어요');
      job.total = j.total;
      for (;;) {
        await new Promise((res) => setTimeout(res, 1500));
        const st = await (await fetch('api/status', { cache: 'no-store' })).json();
        Object.assign(job, { done: st.done, total: st.total, log: st.log, error: st.error });
        updateJobBar();
        if (!st.running) break;
      }
    } catch (e) { job.error = e.message; }
    const err = job.error;
    job = null;
    await Engine.loadLocal(true);
    renderNotice();
    await render();
    if (err) alert(err);
  }
  function jobBar() {
    if (!job) return '';
    return `<div class="job"><div class="job-h">${esc(job.label)} 매물 불러오는 중… <b>${job.done}/${job.total || '?'}</b></div><div class="job-log">${job.log.slice(-3).map(esc).join('<br>')}</div></div>`;
  }
  function updateJobBar() { const el = $('.job'); if (el) el.outerHTML = jobBar(); }
  function collectButton(query, label, fetchedAt) {
    if (!serverMode) return '';
    if (job) return jobBar();
    return `<div class="collect"><button class="collect-btn" data-collect="${esc(query)}" data-label="${esc(label)}">네이버 매물 불러오기</button>` +
      `<span>${fetchedAt ? '마지막 ' + esc(fetchedAt.slice(5, 16).replace('T', ' ')) : '아직 안 불러옴'}</span></div>`;
  }

  // ───────── 검색 방식 탭 ─────────
  function save() { store.set('state', state); }
  function setMode(mode) {
    state.mode = mode;
    for (const b of document.querySelectorAll('.seg button')) b.setAttribute('aria-selected', String(b.dataset.mode === mode));
    $('#regionPanel').hidden = mode !== 'region';
    $('#complexPanel').hidden = mode !== 'complex';
    band = 'all'; shown.clear();
    save(); render();
  }
  for (const b of document.querySelectorAll('.seg button')) b.onclick = () => setMode(b.dataset.mode);

  // ───────── 지역 선택 (시·도 → 시 → 구 → 동) ─────────
  function levelLabel(depth, node) {
    if (Array.isArray(node)) return '읍·면·동';
    return depth === 0 ? '시·도' : depth === 1 ? '시·군·구' : '구';
  }
  function renderSelects() {
    const box = $('#selects');
    box.innerHTML = '';
    let node = IDX.tree;
    for (let depth = 0; ; depth++) {
      const options = Array.isArray(node) ? node : Object.keys(node);
      const label = levelLabel(depth, node);
      const leaf = Array.isArray(node);
      const cur = state.path[depth];
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', label);
      sel.innerHTML = `<option value="">${leaf ? label + ' 전체' : label + ' 선택'}</option>` +
        options.map((o) => `<option${o === cur ? ' selected' : ''}>${esc(o)}</option>`).join('');
      sel.onchange = () => { state.path = state.path.slice(0, depth); if (sel.value) state.path.push(sel.value); band = 'all'; shown.clear(); save(); renderSelects(); render(); };
      const wrap = document.createElement('label');
      wrap.className = 'sel' + (cur ? ' on' : '');
      wrap.innerHTML = `<span>${label}</span>`;
      wrap.appendChild(sel);
      box.appendChild(wrap);
      if (!cur || leaf || !(cur in node)) break;
      node = node[cur];
    }
  }

  // ───────── 단지 자동완성 ─────────
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const chosung = (s) => { let o = ''; for (const ch of s) { const c = ch.charCodeAt(0) - 0xac00; o += c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; } return o; };
  const norm = (s) => s.replace(/[\s()·,.-]+/g, '').toLowerCase();
  const isChoOnly = (s) => s && [...s].every((c) => CHO.includes(c));
  let SEARCH = null; // 첫 입력 때 만든다
  const searchIndex = () => SEARCH || (SEARCH = IDX.complexes.map((c) => { const n = norm(c.name); return { c, n, cho: chosung(n), addr: norm(c.region.slice(1).join('')) }; }));

  function suggest(q) {
    q = norm(q);
    if (!q) return [];
    const cho = isChoOnly(q);
    const out = [];
    for (const it of searchIndex()) {
      let score = -1, at = it.n.indexOf(q);
      if (at >= 0) score = at === 0 ? 100 : 80;
      else if (cho && it.cho.indexOf(q) >= 0) score = it.cho.startsWith(q) ? 70 : 60;
      else if (q.length >= 2 && it.addr.includes(q)) score = 30;
      if (score >= 0) out.push({ ...it, score, at, len: q.length });
    }
    return out.sort((a, b) => b.score - a.score || b.c.n - a.c.n).slice(0, 10);
  }
  function highlight(name, at, len) {
    if (at < 0) return esc(name);
    let i = 0, start = -1, end = -1;
    for (let j = 0; j < name.length; j++) { if (/[\s()·,.-]/.test(name[j])) continue; if (i === at) start = j; if (i === at + len - 1) { end = j + 1; break; } i++; }
    if (start < 0 || end < 0) return esc(name);
    return esc(name.slice(0, start)) + '<mark>' + esc(name.slice(start, end)) + '</mark>' + esc(name.slice(end));
  }
  const addrOf = (c) => c.region.join(' ');

  const q = $('#q'), acList = $('#acList');
  let acItems = [], acActive = -1;
  function openAc() {
    if (!q.value.trim()) { closeAc(); return; }
    acItems = suggest(q.value);
    acActive = acItems.length ? 0 : -1;
    acList.innerHTML = acItems.length
      ? acItems.map((it, i) => `<li role="option" id="ac${i}" data-i="${i}" aria-selected="${i === acActive}"><b>${highlight(it.c.name, it.at, it.len)}</b><small>${esc(addrOf(it.c))}${it.c.built ? ' · ' + it.c.built + '년' : ''} · 6개월 거래 ${it.c.n}건</small></li>`).join('')
      : '<li class="none">일치하는 단지가 없어요 (최근 6개월 거래가 있는 단지만 나와요)</li>';
    acList.hidden = false;
    q.setAttribute('aria-expanded', 'true');
  }
  function closeAc() { acList.hidden = true; q.setAttribute('aria-expanded', 'false'); }
  function moveAc(d) {
    if (!acItems.length) return;
    acActive = (acActive + d + acItems.length) % acItems.length;
    for (const li of acList.querySelectorAll('li[data-i]')) li.setAttribute('aria-selected', String(+li.dataset.i === acActive));
    q.setAttribute('aria-activedescendant', 'ac' + acActive);
    acList.querySelector(`[data-i="${acActive}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  function pickComplex(id) {
    const cx = cxById(id);
    if (!cx) return;
    state.complexId = id;
    q.value = cx.name;
    closeAc(); q.blur();
    const rec = store.get('recent', []).filter((x) => x !== id); rec.unshift(id); store.set('recent', rec.slice(0, 6));
    band = 'all';
    save(); render();
  }
  q.addEventListener('input', openAc);
  q.addEventListener('focus', () => { if (q.value) openAc(); });
  q.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (acList.hidden) openAc(); else moveAc(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveAc(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = acItems[acActive]; if (it) pickComplex(it.c.id); }
    else if (e.key === 'Escape') closeAc();
  });
  acList.addEventListener('pointerdown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pickComplex(acItems[+li.dataset.i].c.id); } });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.ac')) closeAc(); });

  function renderRecent() {
    const rec = store.get('recent', []).map(cxById).filter(Boolean);
    $('#recent').innerHTML = rec.length ? '<span>최근</span>' + rec.map((c) => `<button data-id="${esc(c.id)}">${esc(c.name)}</button>`).join('') : '';
  }
  $('#recent').onclick = (e) => { const b = e.target.closest('button[data-id]'); if (b) pickComplex(b.dataset.id); };

  // ───────── 결과 화면 ─────────
  const BANDS = [['lt20', '20평 미만', 0, 19], ['20', '20평대', 20, 29], ['30', '30평대', 30, 39], ['40', '40평대', 40, 49], ['50', '50평 이상', 50, 999]];
  const bandOf = (py) => BANDS.find((b) => py >= b[2] && py <= b[3]);
  const KIND = { new: ['new', '신규 급매'], low: ['low', '저가 매물'], deal: ['deal', '실거래 이하'] };

  // 한 평형의 호가 분포: 점마다 매물, 급매는 색, 검은 선 = 호가 중간값, 초록 선 = 최근 실거래 중간값
  function rangeBar(g, focusId) {
    const ps = g.all.map((l) => l.price).concat(g.dealRef ? [g.dealRef] : []);
    const min = Math.min(...ps), max = Math.max(...ps), span = max - min || 1;
    const x = (p) => (4 + 92 * (p - min) / span).toFixed(2) + '%';
    const dots = g.all.map((l) => `<i class="d${l.hit ? ' ' + l.hit.kind : ''}${l.id === focusId ? ' me' : ''}${opt.excludeLow && l.floor <= 3 ? ' x' : ''}" style="left:${x(l.price)}"></i>`).join('');
    return `<div class="bar" aria-hidden="true"><div class="track"></div><i class="med" style="left:${x(g.stats.median)}"></i>${g.dealRef ? `<i class="deal-line" style="left:${x(g.dealRef)}"></i>` : ''}${dots}</div>
      <div class="bar-legend"><span>${won(min)}</span><span>호가 중간 ${won(g.stats.median)}${g.dealRef ? ` · <em>실거래 ${won(g.dealRef)}</em>` : ''}</span><span>${won(max)}</span></div>`;
  }

  function card(u, g, showComplex) {
    const [cls, label] = KIND[u.kind];
    const cut = u.prevPrice && u.prevPrice > u.price ? `<span class="tag cut">가격 인하 −${won(u.prevPrice - u.price)}</span>` : '';
    const vsDeal = u.kind !== 'deal' && u.vsDeal != null ? `<div class="vs-deal">최근 실거래 중간값 ${won(g.dealRef)} 대비 <b class="${u.vsDeal >= 0 ? '' : 'up'}">${u.vsDeal >= 0 ? '−' : '+'}${pct(Math.abs(u.vsDeal))}</b></div>` : '';
    return `<article class="card">
      <div class="card-top"><span class="tag ${cls}">${label}</span>${cut}<span class="age">${ago(u.age)} 등록</span></div>
      ${showComplex ? `<button class="cx-link" data-id="${esc(g.cx.id)}">${esc(g.cx.name)} <small>${esc(g.cx.dong)}</small></button>` : ''}
      <div class="price-row"><strong class="price">${won(u.price)}</strong><span class="py">${u.py}평 · 전용 ${u.ex}㎡</span></div>
      <div class="diff">${u.refLabel} ${won(u.ref)}보다 <b>−${won(u.diff)}</b> <span class="muted">(${pct(u.diff / u.ref)})</span></div>
      ${vsDeal}
      <div class="meta">${[u.dong, (u.floorText || u.floor + '/' + u.floors) + '층', u.dir, u.memo].filter(Boolean).map(esc).join(' · ')}</div>
      ${u.realtor ? `<div class="meta">${esc(u.realtor)}</div>` : ''}
      ${rangeBar(g, u.id)}
      ${u.url ? `<a class="naver" href="${esc(u.url)}" target="_blank" rel="noopener">네이버에서 보기 ↗</a>` : ''}
    </article>`;
  }

  function dealStrip(g) {
    if (!g.deals.length) return '';
    const recent = g.deals.slice(0, 4).map((d) => `<li${d.direct ? ' class="direct" title="직거래"' : ''}><span>${md(d.date)}</span><b>${won(d.price)}</b><small>${d.floor}층${d.direct ? ' · 직거래' : ''}</small></li>`).join('');
    return `<div class="deals"><div class="deals-h">최근 실거래 <span>${g.dealRef ? `기준 중간값 ${won(g.dealRef)} (${g.dealRecent ? '3개월' : '6개월'} ${g.dealRefN}건)` : ''}</span></div><ul>${recent}</ul></div>`;
  }

  function listingTable(g) {
    const tag = (l) => l.hit ? `<span class="tag ${l.hit.kind} sm">${KIND[l.hit.kind][1].replace(' 급매', '').replace(' 매물', '').replace(' 이하', '')}</span>` : opt.excludeLow && l.floor <= 3 ? '<span class="muted sm">저층</span>' : '';
    return `<table class="all"><thead><tr><th>호가</th><th>동·층</th><th>등록</th><th></th></tr></thead><tbody>` +
      g.all.map((l) => `<tr class="${l.hit ? l.hit.kind : ''}${opt.excludeLow && l.floor <= 3 ? ' x' : ''}"><td><b>${won(l.price)}</b>${l.prevPrice && l.prevPrice > l.price ? `<s>${won(l.prevPrice)}</s>` : ''}</td><td>${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">` : ''}${esc(l.dong)} ${esc(l.floorText || l.floor)}층${l.url ? '</a>' : ''}</td><td>${ago(l.age)}</td><td>${tag(l)}</td></tr>`).join('') +
      '</tbody></table>';
  }
  function dealTable(g) {
    return `<table class="all"><thead><tr><th>거래가</th><th>층</th><th>계약일</th><th></th></tr></thead><tbody>` +
      g.deals.map((d) => `<tr class="${d.direct ? 'x' : ''}"><td><b>${won(d.price)}</b></td><td>${d.floor}층</td><td>${d.date.slice(2).replace(/-/g, '.')}</td><td>${d.direct ? '<span class="muted sm">직거래</span>' : ''}</td></tr>`).join('') +
      '</tbody></table>';
  }

  function chips(groups) {
    const present = BANDS.filter((b) => groups.some((g) => bandOf(g.py) === b));
    if (present.length < 2) return '';
    const cnt = (b) => groups.filter((g) => !b || bandOf(g.py) === b).reduce((s, g) => s + g.urgent.length, 0);
    return `<div class="chips"><button data-band="all" aria-pressed="${band === 'all'}">전체 <em>${cnt()}</em></button>` +
      present.map((b) => `<button data-band="${b[0]}" aria-pressed="${band === b[0]}">${b[1]} <em>${cnt(b)}</em></button>`).join('') + '</div>';
  }
  function optLine() {
    return `<button class="opt-line" data-open-settings>신규 ${opt.newDays}일 · 최저 ${opt.k}개 · ${pct(opt.threshold)}↓${opt.useDeals ? ` · 실거래 ${pct(opt.dealThreshold)}↓` : ''}${opt.excludeLow ? ' · 저층 제외' : ''} <u>기준 바꾸기</u></button>`;
  }

  let renderSeq = 0;
  async function render() {
    renderRecent();
    const seq = ++renderSeq;
    let html = '';

    if (state.mode === 'complex' && state.complexId && cxById(state.complexId)) {
      const cx = cxById(state.complexId);
      if (document.activeElement !== q) q.value = cx.name;
      out.innerHTML = '<div class="loading">불러오는 중…</div>';
      const groups = await Engine.analyzeComplex(cx, opt);
      if (seq !== renderSeq) return;
      const total = groups.reduce((s, g) => s + g.urgent.length, 0);
      html += `<div class="cx-head"><div><h2>${esc(cx.name)}</h2><p>${esc(cx.region.join(' '))}${cx.built ? ' · ' + cx.built + '년' : ''}</p></div>
        <div class="count"><b>${total}</b><span>급매</span></div></div>${collectButton('seq=' + encodeURIComponent(cx.id), cx.name, Engine.local()?.complexes[cx.id]?.fetchedAt)}${optLine()}${chips(groups)}`;
      const realMode = !!Engine.local(), collected = realMode && Engine.local().complexes[cx.id];
      for (const g of groups) {
        if (band !== 'all' && bandOf(g.py)[0] !== band) continue;
        html += `<section class="grp"><h3>${g.py}평 <small>전용 ${g.ex}㎡</small><span class="grp-stat">매물 ${g.stats.count} · 실거래 ${g.deals.length}</span></h3>${dealStrip(g)}`;
        if (g.urgent.length) html += g.urgent.map((u) => card(u, g, false)).join('');
        else if (!g.all.length) html += `<div class="empty-grp">${realMode && !collected ? '아직 이 단지 매물을 불러오지 않았어요' : '지금 나온 매물이 없어요'}</div>`;
        else html += `<div class="empty-grp">급매 기준에 맞는 매물이 없어요 ${rangeBar(g)}</div>`;
        if (g.all.length) html += `<details><summary>매물 ${g.stats.count}건 전체 보기</summary>${listingTable(g)}</details>`;
        html += `<details><summary>실거래 ${g.deals.length}건 전체 보기</summary>${dealTable(g)}</details></section>`;
      }
      if (!groups.length) html += '<div class="empty">최근 6개월 실거래가 없어요.</div>';
    } else if (state.mode === 'region' && state.path.length >= 2) {
      const cxs = IDX.complexes.filter((c) => state.path.every((p, i) => c.region[i] === p));
      out.innerHTML = `<div class="loading">단지 ${cxs.length}곳 불러오는 중…</div>`;
      const groups = (await Promise.all(cxs.map((c) => Engine.analyzeComplex(c, opt)))).flat();
      if (seq !== renderSeq) return;
      const items = groups.flatMap((g) => g.urgent.map((u) => ({ u, g })));
      const listings = groups.reduce((s, g) => s + g.stats.count, 0);
      html += `<div class="cx-head"><div><h2>${esc(state.path[state.path.length - 1])}</h2><p>단지 ${cxs.length.toLocaleString()}곳 · 매물 ${listings.toLocaleString()}건</p></div>
        <div class="count"><b>${items.length}</b><span>급매</span></div></div>`;
      const leafDong = cxs.length && state.path.length === cxs[0].region.length ? state.path[state.path.length - 1] : null;
      if (leafDong) html += collectButton('sgg=' + cxs[0].sgg + '&dong=' + encodeURIComponent(leafDong), leafDong + ` 단지 ${Math.min(cxs.length, 40)}곳`, null);
      else if (serverMode) html += '<div class="hint sm">매물 불러오기는 동까지 고르면 할 수 있어요.</div>';
      html += optLine();
      html += chips(groups);
      for (const b of BANDS) {
        if (band !== 'all' && band !== b[0]) continue;
        const list = items.filter((it) => bandOf(it.g.py) === b).sort((a, z) => z.u.vsMedian - a.u.vsMedian);
        if (!list.length) continue;
        const n = shown.get(b[0]) || 10;
        html += `<section class="grp"><h3>${b[1]}<span class="grp-stat">급매 ${list.length}건</span></h3>${list.slice(0, n).map((it) => card(it.u, it.g, true)).join('')}`;
        if (list.length > n) html += `<button class="more" data-more="${b[0]}">${Math.min(10, list.length - n)}건 더 보기 (${list.length - n}건 남음)</button>`;
        html += '</section>';
      }
      if (!items.length) html += '<div class="empty">지금 기준으로는 급매가 없어요. 기준을 느슨하게 바꿔 보세요.</div>';
    } else {
      html += `<div class="hint">${state.mode === 'region' ? '시·도와 시·군·구를 고르면 그 지역 급매가 나와요. 동까지 고르면 그 동 단지만 봐요.' : '아파트 이름을 입력하면 추천 목록이 떠요. 초성(ㅇㅁ)이나 동 이름도 돼요.'}</div>`;
    }
    out.innerHTML = html;
  }

  out.addEventListener('click', (e) => {
    const c = e.target.closest('[data-band]');
    if (c) { band = c.dataset.band; render(); return; }
    const m = e.target.closest('[data-more]');
    if (m) { shown.set(m.dataset.more, (shown.get(m.dataset.more) || 10) + 10); render(); return; }
    const l = e.target.closest('.cx-link');
    if (l) { state.complexId = l.dataset.id; setMode('complex'); pickComplex(l.dataset.id); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (e.target.closest('[data-open-settings]')) openSettings();
    const cb = e.target.closest('[data-collect]');
    if (cb) startCollect(cb.dataset.collect, cb.dataset.label);
  });

  // ───────── 설정 창 ─────────
  const dlg = $('#settings'), form = dlg.querySelector('form');
  function fill(o) { form.newDays.value = o.newDays; form.k.value = o.k; form.threshold.value = o.threshold; form.excludeLow.checked = o.excludeLow; form.useDeals.checked = o.useDeals; form.dealThreshold.value = o.dealThreshold; }
  function openSettings() { fill(opt); dlg.showModal(); }
  $('#openSettings').onclick = openSettings;
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  form.addEventListener('submit', (e) => {
    const v = e.submitter && e.submitter.value;
    if (v === 'reset') { e.preventDefault(); fill(DEFAULT_OPT); return; }
    opt = { newDays: +form.newDays.value, k: +form.k.value, threshold: +form.threshold.value, excludeLow: form.excludeLow.checked, useDeals: form.useDeals.checked, dealThreshold: +form.dealThreshold.value };
    store.set('opt', opt);
    render();
  });

  // 시작: 저장된 경로가 지금 데이터에 없으면 비운다
  { let node = IDX.tree; const ok = []; for (const p of state.path) { if (Array.isArray(node) ? !node.includes(p) : !(p in node)) break; ok.push(p); node = Array.isArray(node) ? null : node[p]; if (!node) break; } state.path = ok; }
  if (state.complexId && !cxById(state.complexId)) state.complexId = null;
  renderSelects();
  setMode(state.mode === 'complex' ? 'complex' : 'region');
})();
