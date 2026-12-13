(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ───────── 설정 ─────────
  const DEFAULT_OPT = { newDays: 3, k: 3, threshold: 0.05, excludeLow: true };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('geupmae.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('geupmae.' + k, JSON.stringify(v)); } catch {} },
  };
  let opt = { ...DEFAULT_OPT, ...store.get('opt', {}) };
  const state = store.get('state', { mode: 'region', path: [], complexId: null });
  let band = 'all';

  // ───────── 숫자 표기 ─────────
  function won(eok) {
    const man = Math.round(eok * 10000);
    const e = Math.floor(man / 10000), m = man % 10000;
    if (!e) return m.toLocaleString() + '만';
    return e + '억' + (m ? ' ' + m.toLocaleString() : '');
  }
  const ago = (d) => d <= 0 ? '오늘' : d === 1 ? '어제' : d + '일 전';
  const pct = (x) => (x * 100).toFixed(1).replace(/\.0$/, '') + '%';

  // ───────── 검색 방식 탭 ─────────
  function setMode(mode) {
    state.mode = mode;
    for (const b of document.querySelectorAll('.seg button')) b.setAttribute('aria-selected', String(b.dataset.mode === mode));
    $('#regionPanel').hidden = mode !== 'region';
    $('#complexPanel').hidden = mode !== 'complex';
    band = 'all';
    save(); render();
  }
  for (const b of document.querySelectorAll('.seg button')) b.onclick = () => setMode(b.dataset.mode);
  function save() { store.set('state', state); }

  // ───────── 지역 선택 (도 → 시 → 구 → 동) ─────────
  function levelLabel(depth, node) {
    if (Array.isArray(node)) return '읍·면·동';
    return depth === 0 ? '시·도' : depth === 1 ? '시·군·구' : '구';
  }
  function renderSelects() {
    const box = $('#selects');
    box.innerHTML = '';
    let node = window.REGIONS;
    for (let depth = 0; ; depth++) {
      const options = Array.isArray(node) ? node : Object.keys(node);
      const label = levelLabel(depth, node);
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', label);
      const cur = state.path[depth];
      const leaf = Array.isArray(node);
      sel.innerHTML = `<option value="">${leaf ? label + ' 전체' : label + ' 선택'}</option>` +
        options.map((o) => `<option${o === cur ? ' selected' : ''}>${esc(o)}</option>`).join('');
      sel.onchange = () => { state.path = state.path.slice(0, depth); if (sel.value) state.path.push(sel.value); band = 'all'; save(); renderSelects(); render(); };
      const wrap = document.createElement('label');
      wrap.className = 'sel' + (cur ? ' on' : '');
      wrap.innerHTML = `<span>${label}</span>`;
      wrap.appendChild(sel);
      box.appendChild(wrap);
      if (!cur || leaf) break;
      node = node[cur];
    }
  }

  // ───────── 단지 자동완성 ─────────
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const chosung = (s) => [...s].map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; }).join('');
  const norm = (s) => s.replace(/\s+/g, '').toLowerCase();
  const isChoOnly = (s) => s && [...s].every((c) => CHO.includes(c));
  const INDEX = window.COMPLEXES.map((c) => ({ c, n: norm(c.name), cho: chosung(norm(c.name)), dong: c.region[c.region.length - 1], addr: c.region.join(' ') }));

  function suggest(q) {
    q = norm(q);
    if (!q) return [];
    const out = [];
    for (const it of INDEX) {
      let score = -1, at = -1;
      if ((at = it.n.indexOf(q)) >= 0) score = at === 0 ? 100 : 80 - at;
      else if (isChoOnly(q) && (at = it.cho.indexOf(q)) >= 0) score = at === 0 ? 70 : 60 - at;
      else if (norm(it.addr).includes(q)) score = 30;
      if (score >= 0) out.push({ ...it, score, at: it.n.indexOf(q) >= 0 ? at : -1, len: q.length });
    }
    return out.sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name, 'ko')).slice(0, 8);
  }
  function highlight(name, at, len) {
    if (at < 0) return esc(name);
    // 공백 없는 위치 → 원래 이름의 위치로
    let i = 0, start = -1, end = -1;
    for (let j = 0; j < name.length; j++) { if (/\s/.test(name[j])) continue; if (i === at) start = j; if (i === at + len - 1) { end = j + 1; break; } i++; }
    if (start < 0 || end < 0) return esc(name);
    return esc(name.slice(0, start)) + '<mark>' + esc(name.slice(start, end)) + '</mark>' + esc(name.slice(end));
  }

  const q = $('#q'), acList = $('#acList');
  let acItems = [], acActive = -1;
  function openAc() {
    acItems = suggest(q.value);
    acActive = acItems.length ? 0 : -1;
    if (!q.value.trim()) { closeAc(); return; }
    acList.innerHTML = acItems.length
      ? acItems.map((it, i) => `<li role="option" id="ac${i}" data-i="${i}" aria-selected="${i === acActive}"><b>${highlight(it.c.name, it.at, it.len)}</b><small>${esc(it.addr)} · ${it.c.units.toLocaleString()}세대 · ${it.c.built}년</small></li>`).join('')
      : '<li class="none">일치하는 단지가 없어요</li>';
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
    const cx = window.COMPLEXES.find((c) => c.id === id);
    if (!cx) return;
    state.complexId = id;
    q.value = cx.name;
    closeAc(); q.blur();
    const rec = store.get('recent', []).filter((x) => x !== id); rec.unshift(id); store.set('recent', rec.slice(0, 6));
    save(); render();
  }
  q.addEventListener('input', openAc);
  q.addEventListener('focus', () => { if (q.value) openAc(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (acList.hidden) openAc(); else moveAc(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveAc(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (e.isComposing) return; const it = acItems[acActive]; if (it) pickComplex(it.c.id); }
    else if (e.key === 'Escape') closeAc();
  });
  acList.addEventListener('pointerdown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pickComplex(acItems[+li.dataset.i].c.id); } });
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.ac')) closeAc(); });

  function renderRecent() {
    const rec = store.get('recent', []).map((id) => window.COMPLEXES.find((c) => c.id === id)).filter(Boolean);
    $('#recent').innerHTML = rec.length ? '<span>최근</span>' + rec.map((c) => `<button data-id="${c.id}">${esc(c.name)}</button>`).join('') : '';
  }
  $('#recent').onclick = (e) => { const b = e.target.closest('button[data-id]'); if (b) pickComplex(b.dataset.id); };

  // ───────── 결과 화면 ─────────
  const BANDS = [['lt20', '20평 미만', 0, 19], ['20', '20평대', 20, 29], ['30', '30평대', 30, 39], ['40', '40평대', 40, 49], ['50', '50평 이상', 50, 999]];
  const bandOf = (py) => BANDS.find((b) => py >= b[2] && py <= b[3]);

  // 한 평형 매물 가격 분포: 점마다 매물, 급매는 색, 중간값은 세로선
  function rangeBar(g, focusId) {
    const { min, max } = { min: Math.min(...g.all.map((l) => l.price)), max: Math.max(...g.all.map((l) => l.price)) };
    const span = max - min || 1;
    const x = (p) => (4 + 92 * (p - min) / span).toFixed(2) + '%';
    const dots = g.all.map((l) => `<i class="d${l.hit ? ' ' + l.hit.kind : ''}${l.id === focusId ? ' me' : ''}${opt.excludeLow && l.floor <= 3 ? ' x' : ''}" style="left:${x(l.price)}"></i>`).join('');
    return `<div class="bar" aria-hidden="true"><div class="track"></div><i class="med" style="left:${x(g.stats.median)}"></i>${dots}</div>
      <div class="bar-legend"><span>${won(min)}</span><span>중간 ${won(g.stats.median)}</span><span>${won(max)}</span></div>`;
  }

  function card(u, g, showComplex) {
    const kind = u.kind === 'new' ? '<span class="tag new">신규 급매</span>' : '<span class="tag low">저가 매물</span>';
    const cut = u.prevPrice && u.prevPrice > u.price ? `<span class="tag cut">가격 인하 −${won(u.prevPrice - u.price)}</span>` : '';
    return `<article class="card">
      <div class="card-top">${kind}${cut}<span class="age">${ago(u.age)} 등록</span></div>
      ${showComplex ? `<button class="cx-link" data-id="${g.cx.id}">${esc(g.cx.name)} <small>${esc(g.cx.region.slice(-1)[0])}</small></button>` : ''}
      <div class="price-row"><strong class="price">${won(u.price)}</strong><span class="py">${u.py}평 · 전용 ${u.ex}㎡</span></div>
      <div class="diff">${u.refLabel} ${won(u.ref)}보다 <b>−${won(u.diff)}</b> <span class="muted">(${pct(u.diff / u.ref)})</span></div>
      <div class="meta">${esc(u.dong)} · ${u.floor}/${u.floors}층 · ${esc(u.dir)}${u.memo ? ' · ' + esc(u.memo) : ''}</div>
      ${rangeBar(g, u.id)}
    </article>`;
  }

  function table(g) {
    return `<table class="all"><thead><tr><th>가격</th><th>동·층</th><th>등록</th><th></th></tr></thead><tbody>` +
      g.all.map((l) => `<tr class="${l.hit ? l.hit.kind : ''}${opt.excludeLow && l.floor <= 3 ? ' x' : ''}"><td><b>${won(l.price)}</b>${l.prevPrice && l.prevPrice > l.price ? `<s>${won(l.prevPrice)}</s>` : ''}</td><td>${esc(l.dong)} ${l.floor}층</td><td>${ago(l.age)}</td><td>${l.hit ? (l.hit.kind === 'new' ? '<span class="tag new sm">신규</span>' : '<span class="tag low sm">저가</span>') : opt.excludeLow && l.floor <= 3 ? '<span class="muted sm">저층</span>' : ''}</td></tr>`).join('') +
      '</tbody></table>';
  }

  function chips(groups) {
    const present = BANDS.filter((b) => groups.some((g) => bandOf(g.py) === b));
    if (present.length < 2) return '';
    const cnt = (b) => groups.filter((g) => !b || bandOf(g.py) === b).reduce((s, g) => s + g.urgent.length, 0);
    return `<div class="chips">` +
      `<button data-band="all" aria-pressed="${band === 'all'}">전체 <em>${cnt()}</em></button>` +
      present.map((b) => `<button data-band="${b[0]}" aria-pressed="${band === b[0]}">${b[1]} <em>${cnt(b)}</em></button>`).join('') + '</div>';
  }

  function optLine() {
    return `<button class="opt-line" data-open-settings>신규 ${opt.newDays}일 · 최저 ${opt.k}개 · ${pct(opt.threshold)}↓${opt.excludeLow ? ' · 저층 제외' : ''} <u>기준 바꾸기</u></button>`;
  }

  let renderSeq = 0;
  async function render() {
    renderRecent();
    const seq = ++renderSeq;
    const out = $('#results');
    let html = '';

    if (state.mode === 'complex' && state.complexId) {
      const cx = window.COMPLEXES.find((c) => c.id === state.complexId);
      if (!cx) { out.innerHTML = ''; return; }
      if (q.value !== cx.name && document.activeElement !== q) q.value = cx.name;
      const groups = await Engine.analyzeComplex(cx, opt);
      if (seq !== renderSeq) return;
      const total = groups.reduce((s, g) => s + g.urgent.length, 0);
      html += `<div class="cx-head"><div><h2>${esc(cx.name)}</h2><p>${esc(cx.region.join(' '))} · ${cx.units.toLocaleString()}세대 · ${cx.built}년</p></div>
        <div class="count"><b>${total}</b><span>급매</span></div></div>${optLine()}${chips(groups)}`;
      for (const g of groups) {
        if (band !== 'all' && bandOf(g.py)[0] !== band) continue;
        html += `<section class="grp"><h3>${g.py}평 <small>전용 ${g.ex}㎡</small><span class="grp-stat">매물 ${g.stats.count} · 최저 ${won(g.stats.min)}</span></h3>`;
        html += g.urgent.length ? g.urgent.map((u) => card(u, g, false)).join('') : `<div class="empty-grp">급매 기준에 맞는 매물이 없어요 ${rangeBar(g)}</div>`;
        html += `<details><summary>전체 매물 ${g.stats.count}건 보기</summary>${table(g)}</details></section>`;
      }
    } else if (state.mode === 'region' && state.path.length) {
      const cxs = window.COMPLEXES.filter((c) => state.path.every((p, i) => c.region[i] === p));
      const groups = (await Promise.all(cxs.map((c) => Engine.analyzeComplex(c, opt)))).flat();
      if (seq !== renderSeq) return;
      const items = groups.flatMap((g) => g.urgent.map((u) => ({ u, g })));
      const listings = groups.reduce((s, g) => s + g.stats.count, 0);
      html += `<div class="cx-head"><div><h2>${esc(state.path[state.path.length - 1])}</h2><p>단지 ${cxs.length}곳 · 매물 ${listings.toLocaleString()}건</p></div>
        <div class="count"><b>${items.length}</b><span>급매</span></div></div>${optLine()}`;
      if (!cxs.length) html += '<div class="empty">이 지역에는 아직 단지 데이터가 없어요.</div>';
      html += chips(groups);
      for (const b of BANDS) {
        if (band !== 'all' && band !== b[0]) continue;
        const list = items.filter((it) => bandOf(it.g.py) === b).sort((a, z) => z.u.vsMedian - a.u.vsMedian);
        if (!list.length) continue;
        html += `<section class="grp"><h3>${b[1]}<span class="grp-stat">급매 ${list.length}건</span></h3>${list.map((it) => card(it.u, it.g, true)).join('')}</section>`;
      }
      if (cxs.length && !items.length) html += '<div class="empty">지금 기준으로는 급매가 없어요. 기준을 느슨하게 바꿔 보세요.</div>';
    } else {
      // 첫 화면: 전체에서 할인 폭이 큰 급매
      const groups = (await Promise.all(window.COMPLEXES.map((c) => Engine.analyzeComplex(c, opt)))).flat();
      if (seq !== renderSeq) return;
      const top = groups.flatMap((g) => g.urgent.map((u) => ({ u, g }))).sort((a, z) => z.u.vsMedian - a.u.vsMedian).slice(0, 10);
      html += `<div class="hint">${state.mode === 'region' ? '시·도부터 차례로 골라 주세요. 동까지 고르면 그 동 단지만 봐요.' : '아파트 이름을 입력하면 추천 목록이 떠요.'}</div>`;
      html += `<section class="grp"><h3>오늘 할인 폭이 큰 급매 <span class="grp-stat">전체 단지</span></h3>${optLine()}${top.map((it) => card(it.u, it.g, true)).join('')}</section>`;
    }
    out.innerHTML = html;
  }

  $('#results').addEventListener('click', (e) => {
    const c = e.target.closest('[data-band]');
    if (c) { band = c.dataset.band; render(); return; }
    const l = e.target.closest('.cx-link');
    if (l) { setMode('complex'); pickComplex(l.dataset.id); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (e.target.closest('[data-open-settings]')) openSettings();
  });

  // ───────── 설정 창 ─────────
  const dlg = $('#settings'), form = dlg.querySelector('form');
  function fill(o) { form.newDays.value = o.newDays; form.k.value = o.k; form.threshold.value = o.threshold; form.excludeLow.checked = o.excludeLow; }
  function openSettings() { fill(opt); dlg.showModal(); }
  $('#openSettings').onclick = openSettings;
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  form.addEventListener('submit', (e) => {
    const v = e.submitter && e.submitter.value;
    if (v === 'reset') { e.preventDefault(); fill(DEFAULT_OPT); return; }
    opt = { newDays: +form.newDays.value, k: +form.k.value, threshold: +form.threshold.value, excludeLow: form.excludeLow.checked };
    store.set('opt', opt);
    render();
  });

  // 시작
  if (state.mode === 'complex' && state.complexId) { const cx = window.COMPLEXES.find((c) => c.id === state.complexId); if (cx) q.value = cx.name; }
  renderSelects();
  setMode(state.mode || 'region');
})();
