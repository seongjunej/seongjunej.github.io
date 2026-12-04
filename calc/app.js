/* CAS 계산기 UI */
'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('cas.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('cas.' + k, JSON.stringify(v)); } catch (e) {} },
  };

  // ------------------------------------------------------------ 상태
  const state = {
    text: '', caret: 0,
    history: LS.get('history', []),      // {in, out, tex, err, stored}
    defs: LS.get('defs', []),            // 변수/함수 정의 줄 (재시작 시 재실행)
    settings: Object.assign({ deg: false, approx: false, digits: 10 }, LS.get('settings', {})),
    tab: LS.get('tab', '123'),
    abc: false,
    recall: -1,
  };

  // ------------------------------------------------------------ 엔진
  const engine = {
    w: null, ready: false, seq: 0, pend: new Map(), queue: [], busyTimer: null,
    start() {
      this.ready = false;
      setStatus('load', '엔진 불러오는 중… (처음 한 번은 약 20MB 다운로드)');
      this.w = new Worker('worker.js?v1', { type: 'module' });
      this.w.onmessage = (e) => this.onmsg(e.data);
      this.w.onerror = (e) => setStatus('fail', '엔진 오류: ' + (e.message || ''));
    },
    async onready() {
      // 설정과 저장된 정의를 먼저 복원한 뒤 대기열 실행
      this._internal = true;
      try {
        await this.call('set_setting', ['deg', state.settings.deg]);
        await this.call('set_setting', ['approx', state.settings.approx]);
        await this.call('set_setting', ['digits', state.settings.digits]);
        for (const d of state.defs) { try { await this.call('run', [d, false]); } catch (e) {} }
      } finally { this._internal = false; }
      this.ready = true;
      setStatus('ready', '준비됨');
      const q = this.queue; this.queue = [];
      q.forEach((f) => f());
    },
    onmsg(m) {
      if (m.type === 'ready') { this.onready(m.ms); return; }
      if (m.type === 'fatal') { setStatus('fail', '엔진을 불러오지 못했습니다: ' + m.error); return; }
      const p = this.pend.get(m.id);
      if (!p) return;
      this.pend.delete(m.id);
      if (!this.pend.size) this.idle();
      m.error ? p.reject(new Error(m.error)) : p.resolve(m.out);
    },
    call(fn, args) {
      return new Promise((resolve, reject) => {
        const go = () => {
          const id = ++this.seq;
          this.pend.set(id, { resolve, reject });
          this.w.postMessage({ id, fn, args });
          this.busy();
        };
        if (this.ready || this._internal) go(); else this.queue.push(go);
      });
    },
    busy() {
      if (!this.ready) return;
      setStatus('busy', '계산 중…');
      clearTimeout(this.busyTimer);
      this.busyTimer = setTimeout(() => {
        setStatus('busy', '계산이 오래 걸립니다 ', '중단', () => this.restart());
      }, 6000);
    },
    idle() { clearTimeout(this.busyTimer); if (this.ready) setStatus('ready', '준비됨'); },
    restart() {
      clearTimeout(this.busyTimer);
      this.w.terminate();
      for (const p of this.pend.values()) p.reject(new Error('계산을 중단했습니다'));
      this.pend.clear();
      this.start();
    },
  };

  function setStatus(kind, text, btnLabel, btnFn) {
    const s = $('#status');
    s.className = 'status ' + kind;
    const t = $('#statusText');
    t.textContent = text;
    if (btnLabel) {
      const b = document.createElement('button');
      b.textContent = btnLabel;
      b.onclick = btnFn;
      t.appendChild(b);
    }
  }

  // ------------------------------------------------------------ 렌더링
  function tex(el, src, display) {
    try {
      src = src.replace(/\\left\[\\begin\{matrix\}/g, '{\\def\\arraystretch{1.6}\\left[\\begin{matrix}').replace(/\\end\{matrix\}\\right\]/g, '\\end{matrix}\\right]}');
      katex.render(src, el, { throwOnError: false, displayMode: !!display, strict: 'ignore', trust: false, output: 'html' });
    } catch (e) {
      el.textContent = src;
    }
  }

  function renderLine() {
    const el = $('#line');
    el.innerHTML = '';
    if (!state.text) {
      const c = document.createElement('span'); c.className = 'caret'; el.appendChild(c);
      const p = document.createElement('span'); p.className = 'ph'; p.textContent = ' 식을 입력하세요'; el.appendChild(p);
      return;
    }
    const chars = Array.from(state.text);
    chars.forEach((ch, i) => {
      if (i === state.caret) { const c = document.createElement('span'); c.className = 'caret'; el.appendChild(c); }
      const s = document.createElement('span'); s.className = 'c'; s.textContent = ch; s.dataset.i = i;
      el.appendChild(s);
    });
    if (state.caret >= chars.length) { const c = document.createElement('span'); c.className = 'caret'; el.appendChild(c); }
    const caret = el.querySelector('.caret');
    if (caret) caret.scrollIntoView({ block: 'nearest' });
  }

  function itemEl(h, idx) {
    const d = document.createElement('div');
    d.className = 'item' + (h.pending ? ' pending' : '');
    d.dataset.idx = idx;
    const i = document.createElement('div'); i.className = 'in'; i.textContent = h.in;
    if (h.approx) { const tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = '≈'; i.appendChild(tg); }
    if (h.stored) { const tg = document.createElement('span'); tg.className = 'tag'; tg.textContent = '저장됨'; i.appendChild(tg); }
    d.appendChild(i);
    if (h.pending) {
      const o = document.createElement('div'); o.className = 'out'; o.textContent = '…'; d.appendChild(o);
    } else if (h.err) {
      const o = document.createElement('div'); o.className = 'err'; o.textContent = h.err; d.appendChild(o);
    } else {
      const o = document.createElement('div'); o.className = 'out';
      tex(o, h.tex || '', true);
      d.appendChild(o);
      if (h.hint) { const hn = document.createElement('div'); hn.className = 'hint'; tex(hn, '\\approx ' + h.hint, false); d.appendChild(hn); }
    }
    const ops = document.createElement('div'); ops.className = 'ops';
    const mk = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = (e) => { e.stopPropagation(); fn(); }; ops.appendChild(b); };
    mk('입력 다시 쓰기', () => { setText(h.in); deselect(); });
    if (!h.err && h.out) {
      mk('결과 넣기', () => { insert(wrapIfNeeded(h.out)); deselect(); });
      mk('≈ 근사값', () => { deselect(); submit(h.in, true); });
      mk('복사', () => copy(h.out));
    }
    mk('삭제', () => { state.history.splice(idx, 1); saveHistory(); renderHistory(); });
    d.appendChild(ops);
    d.onclick = () => {
      const was = d.classList.contains('sel');
      deselect();
      if (!was) d.classList.add('sel');
    };
    return d;
  }

  function wrapIfNeeded(s) {
    if (/^[\w.]+$/.test(s)) return s;
    if (/\b(or|and)\b|\n|:/.test(s)) return s;
    return '(' + s + ')';
  }

  function deselect() { document.querySelectorAll('.item.sel').forEach((x) => x.classList.remove('sel')); }

  function renderHistory() {
    const H = $('#history');
    H.querySelectorAll('.item').forEach((x) => x.remove());
    $('#emptyMsg').style.display = state.history.length ? 'none' : '';
    state.history.forEach((h, i) => H.appendChild(itemEl(h, i)));
    H.scrollTop = H.scrollHeight;
  }

  function saveHistory() {
    LS.set('history', state.history.filter((h) => !h.pending).slice(-200));
  }

  function copy(s) {
    if (navigator.clipboard) navigator.clipboard.writeText(s).catch(() => {});
  }

  // ------------------------------------------------------------ 입력 편집
  function setText(t, caret) {
    state.text = t;
    state.caret = caret == null ? Array.from(t).length : caret;
    syncSys();
    renderLine();
  }

  function needsStar(prev) { return /[0-9A-Za-z_)\]πͰ-Ͽ.]$/.test(prev); }

  function insert(s) {
    const chars = Array.from(state.text);
    const before = chars.slice(0, state.caret).join('');
    const after = chars.slice(state.caret).join('');
    if (s.startsWith('*_') && !needsStar(before.trimEnd())) s = s.slice(1);
    let pos = s.indexOf('¦');
    if (pos < 0) pos = Array.from(s).length; else { pos = Array.from(s.slice(0, pos)).length; s = s.replace('¦', ''); }
    state.text = before + s + after;
    state.caret = Array.from(before).length + pos;
    state.recall = -1;
    syncSys();
    renderLine();
  }

  function backspace() {
    if (state.caret === 0) return;
    const chars = Array.from(state.text);
    // 함수 이름+괄호를 통째로 지우기
    const before = chars.slice(0, state.caret).join('');
    const m = before.match(/([A-Za-z_]\w*)\($/);
    const n = m && m[1].length > 1 ? m[0].length : 1;
    chars.splice(state.caret - n, n);
    state.text = chars.join('');
    state.caret -= n;
    syncSys();
    renderLine();
  }

  function move(d) {
    const len = Array.from(state.text).length;
    state.caret = Math.max(0, Math.min(len, state.caret + d));
    syncSys();
    renderLine();
  }

  $('#line').addEventListener('click', (e) => {
    const c = e.target.closest('.c');
    if (c) {
      const r = c.getBoundingClientRect();
      state.caret = +c.dataset.i + (e.clientX > r.left + r.width / 2 ? 1 : 0);
    } else {
      state.caret = Array.from(state.text).length;
    }
    renderLine();
  });

  // 시스템 키보드(ABC) 모드
  const sys = $('#sysInput');
  function syncSys() {
    if (!state.abc) return;
    if (sys.value !== state.text) sys.value = state.text;
    try { const u = state.text.slice(0, caretToUnits(state.caret)); sys.setSelectionRange(u.length, u.length); } catch (e) {}
  }
  function caretToUnits(c) { return Array.from(state.text).slice(0, c).join('').length; }
  sys.addEventListener('input', () => {
    state.text = sys.value;
    state.caret = Array.from(sys.value.slice(0, sys.selectionStart)).length;
  });
  sys.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); state.text = sys.value; doEnter(false); }
  });
  function setAbc(on) {
    state.abc = on;
    document.body.classList.toggle('abc', on);
    if (on) { sys.value = state.text; sys.focus(); syncSys(); } else { sys.blur(); state.caret = Math.min(state.caret, Array.from(state.text).length); renderLine(); }
  }

  // ------------------------------------------------------------ 실행
  async function submit(line, approx) {
    line = line.trim();
    if (!line) return;
    const h = { in: line, pending: true, approx: !!approx };
    state.history.push(h);
    renderHistory();
    try {
      const r = JSON.parse(await engine.call('run', [line, !!approx]));
      delete h.pending;
      if (r.empty) { state.history.splice(state.history.indexOf(h), 1); }
      else if (r.error) h.err = r.error;
      else {
        h.out = r.out; h.tex = r.tex; h.stored = r.stored; h.hint = r.hint;
        if (r.stored) {
          const name = definedName(line);
          state.defs = state.defs.filter((d) => definedName(d) !== name);
          state.defs.push(line);
          LS.set('defs', state.defs);
        }
      }
    } catch (e) {
      delete h.pending;
      h.err = e.message;
    }
    saveHistory();
    renderHistory();
  }

  function definedName(line) {
    let m = line.match(/^\s*([A-Za-z_Ͱ-Ͽ]\w*)\s*(\([^)]*\))?\s*:=/);
    if (m) return m[1];
    m = line.match(/(?:->|→)\s*([A-Za-z_Ͱ-Ͽ]\w*)\s*$/);
    return m ? m[1] : line;
  }

  function doEnter(approx) {
    if (!state.text.trim()) {
      // 빈 입력에서 실행 → 직전 입력 다시 계산
      const last = state.history[state.history.length - 1];
      if (last && approx) submit(last.in, true);
      return;
    }
    const line = state.text;
    setText('');
    submit(line, approx);
  }

  // ------------------------------------------------------------ 키보드 정의
  // [라벨, 삽입문자열(¦=커서), 클래스]
  const K = (label, ins, cls) => ({ label, ins: ins == null ? label : ins, cls: cls || '' });
  const TABS = {
    '123': { name: '123', keys: [
      K('x'), K('y'), K('='), K('('), K(')'), K('÷', '/', 'op'),
      K('7'), K('8'), K('9'), K('x<sup>□</sup>', '^', 'op'), K('√', 'sqrt(¦)', 'op'), K('×', '*', 'op'),
      K('4'), K('5'), K('6'), K('x²', '^2', 'op'), K('π', 'π', 'op'), K('−', '-', 'op'),
      K('1'), K('2'), K('3'), K(',', ',', 'op'), K('ans', 'ans', 'fn'), K('+', '+', 'op'),
      K('0'), K('.'), K('×10<sup>n</sup>', '*10^', 'sm op'), K('|', ' | ', 'op'), K(':=', ':=', 'op'), K('a/b', '(¦)/()', 'op'),
    ]},
    'cas': { name: '대수', keys: [
      K('solve', 'solve(¦, x)', 'fn'), K('factor', 'factor(¦)', 'fn'), K('expand', 'expand(¦)', 'fn'),
      K('simplify', 'simplify(¦)', 'fn sm'), K('nsolve', 'nsolve(¦, x, 1)', 'fn'), K('csolve', 'csolve(¦, x)', 'fn'),
      K('{x,y} 연립', 'solve([¦, ], [x, y])', 'fn sm'), K('zeros', 'zeros(¦, x)', 'fn'), K('partfrac', 'partfrac(¦)', 'fn sm'),
      K('cancel', 'cancel(¦)', 'fn'), K('collect', 'collect(¦, x)', 'fn sm'), K('approx', 'approx(¦)', 'fn'),
      K('f(x):=', 'f(x):=', 'fn'), K('→ 저장', '->', 'fn sm'), K('| 대입', ' | x=', 'fn sm'), K('and', ' and ', 'fn'),
      K('numer', 'numer(¦)', 'fn'), K('denom', 'denom(¦)', 'fn'),
      K('<', '<', 'op'), K('>', '>', 'op'), K('≤', '<=', 'op'), K('≥', '>=', 'op'), K('[', '[', 'op'), K(']', ']', 'op'),
      K('a'), K('b'), K('c'), K('L'), K('P'), K('w'),
    ]},
    'fn': { name: '함수', keys: [
      K('sin', 'sin(¦)', 'fn'), K('cos', 'cos(¦)', 'fn'), K('tan', 'tan(¦)', 'fn'),
      K('sin⁻¹', 'asin(¦)', 'fn'), K('cos⁻¹', 'acos(¦)', 'fn'), K('tan⁻¹', 'atan(¦)', 'fn'),
      K('ln', 'ln(¦)', 'fn'), K('log₁₀', 'log10(¦)', 'fn'), K('log<sub>b</sub>', 'log(¦, b)', 'fn'),
      K('e<sup>x</sup>', 'exp(¦)', 'fn'), K('<sup>n</sup>√', 'root(¦, 3)', 'fn'), K('|x|', 'abs(¦)', 'fn'),
      K('sinh', 'sinh(¦)', 'fn'), K('cosh', 'cosh(¦)', 'fn'), K('tanh', 'tanh(¦)', 'fn'),
      K('°', '°', 'op'), K('e', 'e', 'op'), K('i', 'i', 'op'),
      K('n!', 'factorial(¦)', 'fn'), K('nCr', 'nCr(¦, )', 'fn'), K('nPr', 'nPr(¦, )', 'fn'),
      K('round', 'round(¦, 2)', 'fn sm'), K('floor', 'floor(¦)', 'fn sm'), K('mod', 'mod(¦, )', 'fn'),
      K('min', 'min(¦, )', 'fn'), K('max', 'max(¦, )', 'fn'), K('∞', 'oo', 'op'), K('atan2', 'atan2(¦, )', 'fn sm'),
      K('re', 're(¦)', 'fn'), K('im', 'im(¦)', 'fn'),
    ]},
    'calc': { name: '미적분', keys: [
      K('d/dx', 'diff(¦, x)', 'fn'), K('d²/dx²', 'diff(¦, x, 2)', 'fn sm'), K('∂/∂', 'diff(¦, )', 'fn'),
      K('∫dx', 'int(¦, x)', 'fn'), K('∫<sub>a</sub><sup>b</sup>', 'int(¦, x, 0, L)', 'fn'), K('lim', 'limit(¦, x, 0)', 'fn'),
      K('Σ', 'sum(¦, k, 1, n)', 'fn'), K('Π', 'product(¦, k, 1, n)', 'fn'), K('taylor', 'taylor(¦, x, 0, 5)', 'fn sm'),
      K('ode', "ode(¦, y, x)", 'fn'), K("y′", "y'", 'op'), K("y″", "y''", 'op'),
      K("y‴", "y'''", 'op'), K("y⁗", "y''''", 'op'), K('y(0)=', ', y(0)=', 'fn sm'),
      K("y′(0)=", ", y'(0)=", 'fn sm'), K("y″(L)=", ", y''(L)=", 'fn sm'), K('∞', 'oo', 'op'),
      K('ode t', "ode(¦, u, t)", 'fn sm'), K("u′", "u'", 'op'), K("u″", "u''", 'op'),
      K('x'), K('t'), K('L'), K('E'), K('I'), K('w'), K('(', '(', 'op'), K(')', ')', 'op'), K('=', '=', 'op'),
    ]},
    'mat': { name: '행렬', keys: [
      K('편집기', '', 'acc wide'), K('[[ ]]', '[[¦]]', 'op'), K('2×2', '[[¦,],[,]]', 'op sm'), K('3×3', '[[¦,,],[,,],[,,]]', 'op sm'), K('[', '[', 'op'),
      K('det', 'det(¦)', 'fn'), K('inv', 'inv(¦)', 'fn'), K('A⁻¹', '^-1', 'op'),
      K('trn', 'trn(¦)', 'fn'), K('eigvals', 'eigvals(¦)', 'fn sm'), K('eigvects', 'eigvects(¦)', 'fn sm'),
      K('rref', 'rref(¦)', 'fn'), K('rank', 'rank(¦)', 'fn'), K('linsolve', 'linsolve(¦, )', 'fn sm'),
      K('identity', 'identity(¦)', 'fn sm'), K('charpoly', 'charpoly(¦)', 'fn sm'), K('trace', 'trace(¦)', 'fn sm'),
      K('dot', 'dot(¦, )', 'fn'), K('cross', 'cross(¦, )', 'fn'), K('norm', 'norm(¦)', 'fn'),
      K(']', ']', 'op'), K(',', ',', 'op'), K('A'), K('K'), K('k'), K('M'),
      K('E'), K('I'), K('L'), K('c'), K('s'),
    ]},
    'unit': { name: '단위', keys: [
      K('kN', '*_kN', 'fn'), K('N', '*_N', 'fn'), K('MN', '*_MN', 'fn'), K('tf', '*_tf', 'fn'), K('kgf', '*_kgf', 'fn'), K('kN·m', '*_kN*_m', 'fn sm'),
      K('m', '*_m', 'fn'), K('cm', '*_cm', 'fn'), K('mm', '*_mm', 'fn'), K('mm²', '*_mm^2', 'fn'), K('mm⁴', '*_mm^4', 'fn'), K('m⁴', '*_m^4', 'fn'),
      K('Pa', '*_Pa', 'fn'), K('kPa', '*_kPa', 'fn'), K('MPa', '*_MPa', 'fn'), K('GPa', '*_GPa', 'fn'), K('kN/m', '*_kN/_m', 'fn sm'), K('kN/m²', '*_kN/_m^2', 'fn sm'),
      K('kg', '*_kg', 'fn'), K('t', '*_t', 'fn'), K('s', '*_s', 'fn'), K('Hz', '*_Hz', 'fn'), K('N/mm²', '*_N/_mm^2', 'fn sm'), K('kN·m²', '*_kN*_m^2', 'fn sm'),
      K('변환 ▸', 'convert(¦, _)', 'acc wide'), K('_kN', '_kN', 'op sm'), K('_m', '_m', 'op sm'), K('_mm', '_mm', 'op sm'), K('_MPa', '_MPa', 'op sm'),
    ]},
    'greek': { name: 'αβ', keys: 'α β γ δ ε ζ θ λ μ ν ξ ρ σ τ φ χ ψ ω Δ Σ Φ Ω η κ'.split(' ').map((g) => K(g, g, 'op'))
      .concat([K('₁', '1', 'op'), K('₂', '2', 'op'), K('′', "'", 'op'), K('_', '_', 'op'), K('ABC', '', 'acc wide')]) },
  };
  const TAB_ORDER = ['123', 'cas', 'fn', 'calc', 'mat', 'unit', 'greek'];

  function renderTabs() {
    const T = $('#tabs');
    T.innerHTML = '';
    TAB_ORDER.forEach((k) => {
      const b = document.createElement('button');
      b.className = 'tab' + (state.tab === k ? ' on' : '');
      b.textContent = TABS[k].name;
      b.onclick = () => { state.tab = k; LS.set('tab', k); if (state.abc) setAbc(false); renderTabs(); renderKeys(); };
      T.appendChild(b);
    });
    const abc = document.createElement('button');
    abc.className = 'tab' + (state.abc ? ' on' : '');
    abc.textContent = 'ABC 키보드';
    abc.onclick = () => { setAbc(!state.abc); renderTabs(); };
    T.appendChild(abc);
  }

  function renderKeys() {
    const G = $('#keys');
    G.innerHTML = '';
    TABS[state.tab].keys.forEach((k) => {
      const b = document.createElement('button');
      b.className = 'key ' + k.cls;
      b.innerHTML = k.label;
      b.onclick = () => onKey(k);
      G.appendChild(b);
    });
  }

  function onKey(k) {
    if (k.label === '편집기') return openMatrixEditor();
    if (k.label === 'ABC') { setAbc(true); renderTabs(); return; }
    insert(k.ins);
    if (navigator.vibrate) navigator.vibrate(5);
  }

  document.querySelectorAll('.act').forEach((b) => {
    b.addEventListener('click', () => {
      const a = b.dataset.act;
      if (a === 'left') move(-1);
      else if (a === 'right') move(1);
      else if (a === 'clear') setText('');
      else if (a === 'back') backspace();
      else if (a === 'enter') doEnter(false);
      else if (a === 'approx') doEnter(true);
      if (state.abc && a !== 'enter' && a !== 'approx') sys.focus();
    });
  });
  // 길게 누르면 계속 지우기
  (() => {
    const b = document.querySelector('[data-act="back"]');
    let t1, t2;
    const stop = () => { clearTimeout(t1); clearInterval(t2); };
    b.addEventListener('touchstart', () => { t1 = setTimeout(() => { t2 = setInterval(backspace, 70); }, 450); }, { passive: true });
    b.addEventListener('touchend', stop); b.addEventListener('touchcancel', stop);
  })();

  // 하드웨어 키보드
  document.addEventListener('keydown', (e) => {
    if (state.abc || !$('#sheet').hidden) return;
    if (e.metaKey || e.ctrlKey) return;
    if (e.key === 'Enter') { e.preventDefault(); doEnter(e.shiftKey); }
    else if (e.key === 'Backspace') { e.preventDefault(); backspace(); }
    else if (e.key === 'ArrowLeft') move(-1);
    else if (e.key === 'ArrowRight') move(1);
    else if (e.key === 'ArrowUp') recall(-1);
    else if (e.key === 'ArrowDown') recall(1);
    else if (e.key === 'Escape') setText('');
    else if (e.key.length === 1) { e.preventDefault(); insert(e.key); }
  });
  function recall(d) {
    const ins = state.history.map((h) => h.in);
    if (!ins.length) return;
    if (state.recall < 0) state.recall = ins.length;
    state.recall = Math.max(0, Math.min(ins.length - 1, state.recall + d));
    const r = state.recall;
    setText(ins[r]);
    state.recall = r;
  }

  // ------------------------------------------------------------ 모드 칩
  function renderChips() {
    const a = $('#chipAngle'); a.textContent = state.settings.deg ? 'DEG' : 'RAD'; a.classList.toggle('on', state.settings.deg);
    const m = $('#chipMode'); m.textContent = state.settings.approx ? '근사' : '정확'; m.classList.toggle('on', state.settings.approx);
  }
  async function setSetting(k, v) {
    state.settings[k] = v;
    LS.set('settings', state.settings);
    renderChips();
    try { await engine.call('set_setting', [k, v]); } catch (e) {}
  }
  $('#chipAngle').onclick = () => setSetting('deg', !state.settings.deg);
  $('#chipMode').onclick = () => setSetting('approx', !state.settings.approx);

  // ------------------------------------------------------------ 시트
  const sheet = $('#sheet');
  function openSheet(title, build) {
    $('#sheetTitle').textContent = title;
    const body = $('#sheetBody');
    body.innerHTML = '';
    build(body);
    sheet.hidden = false;
    body.scrollTop = 0;
  }
  function closeSheet() { sheet.hidden = true; }
  sheet.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });

  document.querySelectorAll('.menu button').forEach((b) => {
    b.onclick = () => PANELS[b.dataset.panel]();
  });

  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const PANELS = {
    formulas() {
      openSheet('구조 공식', (b) => {
        b.appendChild(el('p', '', '<span style="font-size:13px;color:var(--muted)">누르면 입력줄에 들어갑니다. 뒤에 <b>| L=6 and w=10</b> 처럼 값을 대입할 수 있습니다.</span>'));
        window.FORMULAS.forEach((g) => {
          b.appendChild(el('div', 'grp', esc(g.g)));
          g.items.forEach((it) => {
            const c = el('button', 'card');
            c.appendChild(el('div', 't', esc(it.t)));
            const f = el('div', 'f'); tex(f, it.tex, false); c.appendChild(f);
            c.appendChild(el('div', 'c', esc(it.f)));
            c.onclick = () => { closeSheet(); insert(it.f); };
            b.appendChild(c);
          });
        });
      });
    },
    async vars() {
      openSheet('저장된 변수 / 함수', async (b) => {
        b.appendChild(el('p', '', '<span style="font-size:13px;color:var(--muted)"><b>a:=5</b>, <b>f(x):=x^2</b>, <b>식→a</b> 로 저장합니다. 앱을 다시 열어도 유지됩니다.</span>'));
        const list = el('div');
        b.appendChild(list);
        list.textContent = '불러오는 중…';
        try {
          const vars = JSON.parse(await engine.call('list_vars', []));
          list.innerHTML = '';
          if (!vars.length) list.appendChild(el('p', '', '저장된 변수가 없습니다.'));
          vars.forEach(([k, v]) => {
            const c = el('button', 'card');
            c.appendChild(el('div', 't', esc(k)));
            c.appendChild(el('div', 'c', esc(v)));
            c.onclick = () => { closeSheet(); insert(k); };
            list.appendChild(c);
          });
        } catch (e) { list.textContent = e.message; }
        const row = el('div', 'row');
        const clr = el('button', 'btn dng', '모든 변수 삭제');
        clr.onclick = async () => {
          if (!confirm('저장된 변수와 함수를 모두 지울까요?')) return;
          state.defs = []; LS.set('defs', []);
          await engine.call('reset', []);
          closeSheet();
        };
        row.appendChild(clr);
        b.appendChild(row);
      });
    },
    settings() {
      openSheet('설정', (b) => {
        const seg = (label, opts, cur, fn) => {
          const r = el('div', 'row'); r.appendChild(el('label', '', label));
          const s = el('div', 'seg');
          opts.forEach(([v, t]) => {
            const x = el('button', v === cur ? 'on' : '', t);
            x.onclick = () => { s.querySelectorAll('button').forEach((y) => y.classList.remove('on')); x.classList.add('on'); fn(v); };
            s.appendChild(x);
          });
          r.appendChild(s); b.appendChild(r);
        };
        seg('각도', [[false, '라디안'], [true, '도(°)']], state.settings.deg, (v) => setSetting('deg', v));
        seg('결과', [[false, '정확(기호)'], [true, '근사(소수)']], state.settings.approx, (v) => setSetting('approx', v));
        seg('근사 자릿수', [[6, '6'], [8, '8'], [10, '10'], [12, '12'], [15, '15']], state.settings.digits, (v) => setSetting('digits', v));
        const r = el('div', 'row');
        const c1 = el('button', 'btn dng', '계산 기록 지우기');
        c1.onclick = () => { if (confirm('계산 기록을 모두 지울까요?')) { state.history = []; saveHistory(); renderHistory(); closeSheet(); } };
        const c2 = el('button', 'btn', '엔진 다시 시작');
        c2.onclick = () => { engine.restart(); closeSheet(); };
        r.appendChild(c1); r.appendChild(c2); b.appendChild(r);
        b.appendChild(el('p', '', '<span style="font-size:12px;color:var(--muted);line-height:1.6">홈 화면에 추가하면 앱처럼 실행되고, 처음 한 번 불러온 뒤에는 인터넷 없이도 작동합니다.<br>엔진: SymPy (BSD) · Pyodide (MPL-2.0) · 수식 표시: KaTeX (MIT)<br>버전 1</span>'));
      });
    },
    help() { openSheet('도움말', (b) => { b.innerHTML = HELP; b.classList.add('help'); b.querySelectorAll('[data-ex]').forEach((x) => { x.onclick = () => { closeSheet(); setText(x.dataset.ex); }; }); }); },
    graph() { openGraph(); },
  };

  const HELP = `
  <p><b>입력 규칙</b> · 곱셈 기호는 생략 가능(2x, 5w L). 단 여러 글자 이름은 한 변수입니다: <b>EI</b>는 변수 하나, <b>E*I</b> 또는 <b>E I</b>는 곱셈.
  거듭제곱은 <b>^</b>, 소수점이 들어가면 자동으로 근사 계산합니다. <b>≈</b> 버튼은 근사값(소수)으로 계산합니다.</p>
  <h3>대수</h3><table>
  <tr><td>solve(식=식, x)</td><td>방정식 풀기 (실수해)</td></tr>
  <tr><td>solve([식1, 식2], [x, y])</td><td>연립방정식</td></tr>
  <tr><td>csolve(식, x)</td><td>복소수 해 포함</td></tr>
  <tr><td>nsolve(식, x, 초기값)</td><td>수치해 (기호로 안 풀릴 때)</td></tr>
  <tr><td>factor / expand / simplify</td><td>인수분해 / 전개 / 간단히</td></tr>
  <tr><td>partfrac(식)</td><td>부분분수</td></tr>
  <tr><td>식 | x=2 and y=3</td><td>값 대입 (TI의 "with")</td></tr>
  <tr><td>a:=5  ·  식→a</td><td>변수 저장</td></tr>
  <tr><td>f(x):=x^2+1</td><td>함수 정의 → f(3)</td></tr>
  <tr><td>ans</td><td>직전 결과</td></tr>
  </table>
  <h3>미적분</h3><table>
  <tr><td>diff(f, x)  ·  diff(f, x, 2)</td><td>미분 / 2계 미분</td></tr>
  <tr><td>int(f, x)  ·  int(f, x, a, b)</td><td>부정적분 / 정적분</td></tr>
  <tr><td>limit(f, x, a)</td><td>극한</td></tr>
  <tr><td>sum(f, k, 1, n)</td><td>급수 합</td></tr>
  <tr><td>taylor(f, x, 0, 차수)</td><td>테일러 전개</td></tr>
  <tr><td>ode(식, y, x, 조건…)</td><td>미분방정식. y' y'' y'''' 사용, 조건은 y(0)=0, y'(L)=0 형식</td></tr>
  </table>
  <h3>행렬</h3><table>
  <tr><td>[[1,2],[3,4]]</td><td>행렬 입력 (행렬 탭의 편집기 사용 가능)</td></tr>
  <tr><td>A*B, A^-1, k*A</td><td>곱, 역행렬, 스칼라곱</td></tr>
  <tr><td>det, inv, trn, rref, rank</td><td>행렬식, 역행렬, 전치, 기약행사다리꼴, 계수</td></tr>
  <tr><td>eigvals(A) · eigvects(A)</td><td>고유값 / 고유벡터</td></tr>
  <tr><td>linsolve(A, b)</td><td>A·x = b 풀기</td></tr>
  <tr><td>charpoly(A)</td><td>특성다항식</td></tr>
  </table>
  <h3>단위</h3><table>
  <tr><td>10*_kN, 6*_m, 200*_GPa</td><td>단위 붙이기 (단위 탭)</td></tr>
  <tr><td>convert(식, _mm)</td><td>단위 변환</td></tr>
  </table>
  <p>단위가 섞인 결과는 kN·m 기준으로 정리됩니다. 원하는 단위로 보려면 convert 를 쓰세요.</p>
  <h3>예시 (누르면 입력)</h3><table>
  <tr><td data-ex="solve(w*L^2/8=M, L)">solve(w*L^2/8=M, L)</td><td>모멘트에서 경간 구하기</td></tr>
  <tr><td data-ex="P*L^3/(48*E*I) | P=100*_kN and L=6*_m and E=200*_GPa and I=1.2*10^8*_mm^4">P*L^3/(48E*I) | …</td><td>단위 넣은 처짐</td></tr>
  <tr><td data-ex="eigvals([[2k,-k],[-k,k]]/m)">eigvals([[2k,-k],[-k,k]]/m)</td><td>2자유도 ω²</td></tr>
  <tr><td data-ex="ode(E*I*y''''=w, y, x, y(0)=0, y''(0)=0, y(L)=0, y''(L)=0)">ode(EI y''''=w …)</td><td>단순보 처짐곡선</td></tr>
  </table>
  <p style="color:var(--muted);font-size:12px">계산이 오래 걸리면 상태줄의 <b>중단</b>을 누르세요. 저장한 변수는 엔진이 다시 시작될 때 자동으로 복원됩니다.</p>`;

  // ------------------------------------------------------------ 행렬 편집기
  function openMatrixEditor() {
    let R = 2, C = 2;
    const vals = {};
    openSheet('행렬 편집기', (b) => {
      const ctl = el('div', 'row');
      const stepper = (label, get, set) => {
        const w = el('div', 'stepper');
        w.appendChild(el('span', '', label));
        const m = el('button', '', '−'), v = el('span', '', String(get())), p = el('button', '', '+');
        m.onclick = () => { set(Math.max(1, get() - 1)); v.textContent = get(); draw(); };
        p.onclick = () => { set(Math.min(8, get() + 1)); v.textContent = get(); draw(); };
        w.append(m, v, p);
        return w;
      };
      ctl.append(stepper('행', () => R, (x) => { R = x; }), stepper('열', () => C, (x) => { C = x; }));
      b.appendChild(ctl);
      const grid = el('div', 'mgrid');
      b.appendChild(grid);
      const draw = () => {
        grid.innerHTML = '';
        grid.style.gridTemplateColumns = `repeat(${C}, 1fr)`;
        for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
          const inp = el('input', 'tf');
          inp.value = vals[i + ',' + j] || '';
          inp.placeholder = '0';
          inp.autocapitalize = 'off'; inp.autocomplete = 'off'; inp.spellcheck = false;
          inp.oninput = () => { vals[i + ',' + j] = inp.value; };
          grid.appendChild(inp);
        }
      };
      draw();
      const row = el('div', 'row');
      const ok = el('button', 'btn pri', '입력줄에 넣기');
      ok.onclick = () => {
        const rows = [];
        for (let i = 0; i < R; i++) {
          const r = [];
          for (let j = 0; j < C; j++) r.push((vals[i + ',' + j] || '0').trim() || '0');
          rows.push('[' + r.join(',') + ']');
        }
        closeSheet();
        insert('[' + rows.join(',') + ']');
      };
      row.appendChild(ok);
      b.appendChild(row);
    });
  }

  // ------------------------------------------------------------ 그래프
  const COLORS = ['#2f5bea', '#e0552f', '#1f9d55', '#9b51e0', '#d4a106'];
  const gstate = LS.get('graph', { fs: 'x^2-2', x0: -5, x1: 5 });
  function openGraph() {
    openSheet('그래프', (b) => {
      const r1 = el('div', 'row');
      const fIn = el('input', 'tf'); fIn.style.flex = '1'; fIn.value = gstate.fs; fIn.placeholder = 'f(x) ; g(x) …  (세미콜론으로 여러 개)';
      fIn.autocapitalize = 'off'; fIn.autocomplete = 'off'; fIn.spellcheck = false;
      r1.appendChild(fIn);
      b.appendChild(r1);
      const r2 = el('div', 'row');
      const x0 = el('input', 'tf'); x0.style.width = '80px'; x0.value = gstate.x0; x0.inputMode = 'decimal';
      const x1 = el('input', 'tf'); x1.style.width = '80px'; x1.value = gstate.x1; x1.inputMode = 'decimal';
      const go = el('button', 'btn pri', '그리기');
      r2.append(el('span', '', 'x:'), x0, el('span', '', '~'), x1, go);
      b.appendChild(r2);
      const wrap = el('div', 'gwrap');
      const cv = el('canvas'); cv.id = 'gcanvas';
      const tr = el('div', 'gtrace');
      wrap.append(cv, tr);
      b.appendChild(wrap);
      const lg = el('div', 'legend');
      b.appendChild(lg);
      b.appendChild(el('p', '', '<span style="font-size:12px;color:var(--muted)">그래프를 누르면 좌표가 표시됩니다. 저장한 변수와 함수(f(x):=…)도 쓸 수 있습니다.</span>'));
      let data = [];
      const plot = async () => {
        gstate.fs = fIn.value; gstate.x0 = parseFloat(x0.value); gstate.x1 = parseFloat(x1.value);
        if (!(gstate.x1 > gstate.x0)) { tr.textContent = 'x 범위를 확인하세요'; return; }
        LS.set('graph', gstate);
        const fs = gstate.fs.split(';').map((s) => s.trim()).filter(Boolean).slice(0, 5);
        tr.textContent = '계산 중…';
        data = [];
        lg.innerHTML = '';
        for (let k = 0; k < fs.length; k++) {
          try {
            const r = JSON.parse(await engine.call('numeric_samples', [fs[k], 'x', gstate.x0, gstate.x1, 300]));
            if (r.error) { lg.appendChild(el('span', '', `<i style="background:${COLORS[k]}"></i>${esc(fs[k])}: ${esc(r.error)}`)); continue; }
            data.push({ f: fs[k], ys: r.ys, color: COLORS[k] });
            lg.appendChild(el('span', '', `<i style="background:${COLORS[k]}"></i>${esc(fs[k])}`));
          } catch (e) { tr.textContent = e.message; }
        }
        tr.textContent = '';
        draw();
      };
      let view = null;
      const draw = (hx) => {
        const dpr = window.devicePixelRatio || 1;
        const W = cv.clientWidth, H = cv.clientHeight;
        cv.width = W * dpr; cv.height = H * dpr;
        const g = cv.getContext('2d');
        g.scale(dpr, dpr);
        const css = getComputedStyle(document.documentElement);
        g.fillStyle = css.getPropertyValue('--surface'); g.fillRect(0, 0, W, H);
        let lo = Infinity, hi = -Infinity;
        data.forEach((d) => d.ys.forEach((y) => { if (y != null && isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }));
        if (!isFinite(lo)) { lo = -1; hi = 1; }
        // 이상치 제거 (점근선)
        const all = []; data.forEach((d) => d.ys.forEach((y) => { if (y != null && isFinite(y)) all.push(y); }));
        all.sort((a, b) => a - b);
        if (all.length > 20) { lo = all[Math.floor(all.length * 0.02)]; hi = all[Math.ceil(all.length * 0.98) - 1]; }
        if (hi - lo < 1e-12) { hi += 1; lo -= 1; }
        const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
        const X0 = gstate.x0, X1 = gstate.x1;
        const sx = (x) => (x - X0) / (X1 - X0) * W, sy = (y) => H - (y - lo) / (hi - lo) * H;
        view = { X0, X1, lo, hi, W, H };
        // 격자
        g.strokeStyle = css.getPropertyValue('--line'); g.lineWidth = 1;
        g.fillStyle = css.getPropertyValue('--muted'); g.font = '10px ' + css.getPropertyValue('--mono');
        const tick = (a, b2) => { const r = (b2 - a) / 6; const p = Math.pow(10, Math.floor(Math.log10(r))); const m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
        const tx = tick(X0, X1), ty = tick(lo, hi);
        const fmtn = (v) => Math.abs(v) < 1e-10 ? '0' : +v.toPrecision(4) + '';
        for (let x = Math.ceil(X0 / tx) * tx; x <= X1; x += tx) { g.beginPath(); g.moveTo(sx(x), 0); g.lineTo(sx(x), H); g.stroke(); g.fillText(fmtn(x), sx(x) + 2, H - 3); }
        for (let y = Math.ceil(lo / ty) * ty; y <= hi; y += ty) { g.beginPath(); g.moveTo(0, sy(y)); g.lineTo(W, sy(y)); g.stroke(); g.fillText(fmtn(y), 2, sy(y) - 2); }
        g.strokeStyle = css.getPropertyValue('--muted'); g.lineWidth = 1.2;
        if (lo < 0 && hi > 0) { g.beginPath(); g.moveTo(0, sy(0)); g.lineTo(W, sy(0)); g.stroke(); }
        if (X0 < 0 && X1 > 0) { g.beginPath(); g.moveTo(sx(0), 0); g.lineTo(sx(0), H); g.stroke(); }
        // 곡선
        data.forEach((d) => {
          g.strokeStyle = d.color; g.lineWidth = 2; g.beginPath();
          let pen = false;
          const n = d.ys.length - 1;
          d.ys.forEach((y, i) => {
            const x = X0 + (X1 - X0) * i / n;
            if (y == null || !isFinite(y) || y > hi + (hi - lo) * 5 || y < lo - (hi - lo) * 5) { pen = false; return; }
            pen ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y));
            pen = true;
          });
          g.stroke();
        });
        // 추적
        if (hx != null && data.length) {
          const x = X0 + (X1 - X0) * hx / W;
          g.strokeStyle = css.getPropertyValue('--muted'); g.setLineDash([3, 3]);
          g.beginPath(); g.moveTo(hx, 0); g.lineTo(hx, H); g.stroke(); g.setLineDash([]);
          const parts = [];
          data.forEach((d) => {
            const n = d.ys.length - 1, i = Math.round((x - X0) / (X1 - X0) * n);
            const y = d.ys[Math.max(0, Math.min(n, i))];
            if (y != null) { g.fillStyle = d.color; g.beginPath(); g.arc(sx(X0 + (X1 - X0) * i / n), sy(y), 4, 0, 7); g.fill(); parts.push('y=' + (+y.toPrecision(6))); }
          });
          tr.textContent = 'x=' + (+x.toPrecision(6)) + '  ' + parts.join('  ');
        }
      };
      const onTouch = (e) => {
        const r = cv.getBoundingClientRect();
        const p = e.touches ? e.touches[0] : e;
        draw(Math.max(0, Math.min(r.width, p.clientX - r.left)));
        e.preventDefault();
      };
      cv.addEventListener('touchstart', onTouch, { passive: false });
      cv.addEventListener('touchmove', onTouch, { passive: false });
      cv.addEventListener('mousedown', onTouch);
      go.onclick = plot;
      fIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') plot(); });
      requestAnimationFrame(() => { draw(); plot(); });
    });
  }

  // ------------------------------------------------------------ 시작
  function renderExamples() {
    const E = $('#examples');
    window.EXAMPLES.forEach((x) => {
      const b = el('button', '', esc(x));
      b.onclick = () => setText(x);
      E.appendChild(b);
    });
  }

  renderChips();
  renderTabs();
  renderKeys();
  renderExamples();
  renderLine();
  renderHistory();
  engine.start();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
