/* 실물 계산기형 CAS (Nspire CX II CAS 키 배열/동작을 따름) */
'use strict';
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('cas2.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('cas2.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ================================================================ 상태
  const S = {
    mode: 'calc',
    hist: LS.get('hist', []),            // {inJ, out, tex, err, approx, hint}
    defs: LS.get('defs', []),
    set: Object.assign({ deg: false, calc: 'auto', digits: 10 }, LS.get('settings', {})),
    sel: null,                           // {idx, part:'in'|'out'}
    ov: [],                              // 오버레이 스택
    mods: { ctrl: false, shift: false, caps: false },
    graph: Object.assign({ fs: [], win: { x0: -10, x1: 10, y0: -6.67, y1: 6.67 }, cur: 0 }, LS.get('graph', {})),
  };
  const ed = new MathEditor();
  const ged = new MathEditor();
  const saveHist = () => LS.set(S.scratch ? 'shist' : 'hist', S.hist.filter((h) => !h.pending).slice(-150));

  // ================================================================ 엔진
  const engine = {
    w: null, ready: false, seq: 0, pend: new Map(), queue: [], _internal: false,
    start() {
      this.ready = false;
      setBusy(true, 'load');
      this.w = new Worker('worker.js?v8', { type: 'module' });
      this.w.onmessage = (e) => this.onmsg(e.data);
      this.w.onerror = (e) => alertBox('Error', '엔진 오류: ' + (e.message || ''));
      renderHist();
    },
    async onready() {
      this._internal = true;
      try {
        await this.call('set_setting', ['deg', S.set.deg]);
        await this.call('set_setting', ['approx', S.set.calc === 'approx']);
        await this.call('set_setting', ['exact', S.set.calc === 'exact']);
        await this.call('set_setting', ['digits', S.set.digits]);
        for (const d of S.defs) { try { await this.call('run', [d, false]); } catch (e) {} }
      } finally { this._internal = false; }
      this.ready = true;
      setBusy(false);
      renderHist();
      if (S.mode === 'home') renderHome();
      const q = this.queue; this.queue = [];
      q.forEach((f) => f());
    },
    onmsg(m) {
      if (m.type === 'ready') { this.onready(); return; }
      if (m.type === 'fatal') { setBusy(false); alertBox('Error', '엔진을 불러오지 못했습니다: ' + m.error); return; }
      const p = this.pend.get(m.id);
      if (!p) return;
      this.pend.delete(m.id);
      if (!this.pend.size && this.ready) setBusy(false);
      m.error ? p.reject(new Error(m.error)) : p.resolve(m.out);
    },
    call(fn, args) {
      return new Promise((resolve, reject) => {
        const go = () => {
          const id = ++this.seq;
          this.pend.set(id, { resolve, reject });
          this.w.postMessage({ id, fn, args });
          if (this.ready) setBusy(true);
        };
        if (this.ready || this._internal) go(); else this.queue.push(go);
      });
    },
    restart() {
      this.w.terminate();
      for (const p of this.pend.values()) p.reject(new Error('계산을 중단했습니다'));
      this.pend.clear();
      this.start();
    },
  };
  let busyTimer = null;
  function setBusy(on, kind) {
    const b = $('#busy');
    b.classList.toggle('on', !!on);
    clearTimeout(busyTimer);
    if (on && kind !== 'load') {
      busyTimer = setTimeout(() => {
        if (engine.pend.size) confirmBox('계산 중', '계산이 오래 걸립니다.\n중단할까요?', () => engine.restart());
      }, 8000);
    }
  }

  // ================================================================ 렌더링 도우미
  function tex(el, src, display) {
    src = src.replace(/\\left\[\\begin\{matrix\}/g, '\\begin{bmatrix}').replace(/\\end\{matrix\}\\right\]/g, '\\end{bmatrix}');
    try {
      katex.render(src, el, {
        throwOnError: false, displayMode: !!display, strict: 'ignore', output: 'html',
        trust: (c) => c.command === '\\htmlClass',
      });
    } catch (e) { el.textContent = src; }
  }

  // ================================================================ 계산 화면
  function renderHist() {
    const H = $('#hist');
    H.innerHTML = '';
    if (!engine.ready) {
      const d = document.createElement('div');
      d.className = 'loading';
      d.textContent = '엔진 불러오는 중… (처음 한 번은 약 20MB)';
      H.appendChild(d);
    }
    S.hist.forEach((h, i) => {
      const it = document.createElement('div');
      it.className = 'hi';
      const a = document.createElement('div');
      a.className = 'hin' + (S.sel && S.sel.idx === i && S.sel.part === 'in' ? ' sel' : '');
      tex(a, MathEditor.latexOf(h.inJ) + (h.approx ? '\\;\\htmlClass{apx}{\\approx}' : ''), false);
      a.onclick = () => tapHist(i, 'in');
      it.appendChild(a);
      const b = document.createElement('div');
      b.className = 'hout' + (S.sel && S.sel.idx === i && S.sel.part === 'out' ? ' sel' : '');
      if (h.pending) b.textContent = '…';
      else if (h.err) { b.textContent = 'Error: ' + h.err; b.classList.add('err'); }
      else tex(b, h.tex || '', false);
      b.onclick = () => tapHist(i, 'out');
      it.appendChild(b);
      H.appendChild(it);
    });
    if (S.sel) {
      const el = H.querySelector('.sel');
      if (el) el.scrollIntoView({ block: 'nearest' });
    } else H.scrollTop = H.scrollHeight;
  }

  function renderEntry(edr, el) {
    edr = edr || ed; el = el || $('#entry');
    tex(el, edr.toLatex(!S.sel || el.id !== 'entry'), false);
    const c = el.querySelector('.cur') || el.querySelector('.ph.on');
    if (c) {
      const er = el.getBoundingClientRect(), cr = c.getBoundingClientRect();
      const sc = scale();
      if (cr.right > er.right - 4) el.scrollLeft += (cr.right - er.right) / sc + 12;
      if (cr.left < er.left + 4) el.scrollLeft -= (er.left - cr.left) / sc + 12;
    }
  }

  function tapHist(i, part) {
    if (S.ov.length) return;
    if (S.sel && S.sel.idx === i && S.sel.part === part) { pasteSel(); return; }
    S.sel = { idx: i, part };
    renderHist(); renderEntry();
  }

  function pasteSel() {
    const h = S.hist[S.sel.idx];
    if (S.sel.part === 'in') ed.insertJSON(h.inJ);
    else if (!h.err && h.out) ed.insertLinear(h.out);
    S.sel = null;
    renderHist(); renderEntry();
  }

  function moveSel(dir) {
    // 위로: 마지막 결과 → 그 입력 → 이전 결과 …
    const list = [];
    S.hist.forEach((h, i) => { list.push({ idx: i, part: 'in' }); list.push({ idx: i, part: 'out' }); });
    if (!list.length) return false;
    let pos = S.sel ? list.findIndex((x) => x.idx === S.sel.idx && x.part === S.sel.part) : list.length;
    pos += dir;
    if (pos >= list.length) { S.sel = null; }
    else if (pos < 0) return true;
    else S.sel = list[pos];
    renderHist(); renderEntry();
    return true;
  }

  async function evaluate(approx) {
    if (ed.isEmpty()) return;
    const text = ed.toText();
    ed.closeParens();
    const inJ = ed.toJSON();
    const h = { inJ, pending: true, approx: !!approx };
    S.hist.push(h);
    renderHist();
    try {
      const r = JSON.parse(await engine.call('run', [text, !!approx]));
      delete h.pending;
      if (r.empty) { S.hist.pop(); }
      else if (r.error) {
        S.hist.pop();
        alertBox('Error', r.error);
      } else {
        h.out = r.out; h.tex = r.tex; h.hint = r.hint;
        if (r.stored) rememberDef(text);
        if (r.deleted) forgetDefs(r.deleted);
        if (r.reset) { S.defs = []; LS.set('defs', []); }
        ed.clear();
      }
    } catch (e) {
      S.hist.pop();
      alertBox('Error', e.message);
    }
    saveHist();
    renderHist(); renderEntry();
  }

  function defName(line) {
    let m = line.match(/^\s*(?:Define\s+)?([^\W\d][\w]*)\s*(\([^)]*\))?\s*(:=|=)/u);
    if (m) return m[1];
    m = line.match(/(?:->|→)\s*([^\W\d]\w*)\s*$/u);
    return m ? m[1] : line;
  }
  function rememberDef(line) {
    const n = defName(line);
    S.defs = S.defs.filter((d) => defName(d) !== n);
    S.defs.push(line);
    LS.set('defs', S.defs);
  }
  function forgetDefs(names) {
    S.defs = S.defs.filter((d) => !names.includes(defName(d)));
    LS.set('defs', S.defs);
  }

  // ================================================================ 오버레이 (메뉴/팔레트/대화상자)
  const top = () => S.ov[S.ov.length - 1];
  function openOv(o) { S.ov.push(o); renderOv(); }
  function closeOv() { S.ov.pop(); renderOv(); }
  function closeAll() { S.ov = []; renderOv(); }
  function alertBox(title, msg) { openOv({ type: 'alert', title, msg }); }
  function confirmBox(title, msg, yes) { openOv({ type: 'alert', title, msg, yes }); }

  const LBL = '123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function renderOv() {
    const O = $('#ovl');
    O.innerHTML = '';
    S.ov.forEach((o, oi) => {
      const box = document.createElement('div');
      if (o.type === 'menu') {
        o.levels.forEach((lv, li) => {
          const m = document.createElement('div');
          m.className = 'menu';
          m.style.left = (6 + li * 34) + 'px';
          m.style.top = (6 + li * 14) + 'px';
          lv.items.forEach((it, ii) => {
            const r = document.createElement('div');
            r.className = 'mi' + (ii === lv.sel ? ' sel' : '');
            r.innerHTML = `<span class="mk">${LBL[ii]}</span><span class="ml">${esc(it[0])}</span>${Array.isArray(it[1]) ? '<span class="ma">▸</span>' : ''}`;
            r.onclick = () => { if (li !== o.levels.length - 1) o.levels.length = li + 1; lv.sel = ii; menuPick(o); };
            m.appendChild(r);
          });
          O.appendChild(m);
          const s = m.querySelector('.sel');
          if (s) s.scrollIntoView({ block: 'nearest' });
        });
        return;
      }
      if (o.type === 'pal') {
        box.className = 'pal';
        box.innerHTML = `<div class="ttl">${esc(o.title)}</div>`;
        const g = document.createElement('div');
        g.className = 'pgrid';
        g.style.gridTemplateColumns = `repeat(${o.cols}, 1fr)`;
        o.items.forEach((it, ii) => {
          const c = document.createElement('div');
          c.className = 'pc' + (ii === o.sel ? ' sel' : '');
          if (it.tex) tex(c, it.tex, false); else c.textContent = it.label;
          c.onclick = () => { o.sel = ii; palPick(o); };
          g.appendChild(c);
        });
        box.appendChild(g);
        if (o.items[o.sel] && o.items[o.sel].hint) box.appendChild(Object.assign(document.createElement('div'), { className: 'phint', textContent: o.items[o.sel].hint }));
      } else if (o.type === 'list') {
        box.className = 'lst';
        let h = `<div class="ttl">${esc(o.title)}</div>`;
        if (o.tabs) h += '<div class="ltabs">' + o.tabs.map((t, ti) => `<span class="lt${ti === o.tab ? ' on' : ''}" data-t="${ti}">${esc(t.name)}</span>`).join('') + '</div>';
        box.innerHTML = h;
        const L = document.createElement('div');
        L.className = 'lbody';
        const items = listItems(o);
        items.forEach((it, ii) => {
          const r = document.createElement('div');
          r.className = 'li' + (ii === o.sel ? ' sel' : '') + (it.head ? ' head' : '');
          if (it.tex) { const a = document.createElement('span'); a.className = 'lname'; a.textContent = it.label; r.appendChild(a); const b = document.createElement('span'); b.className = 'ltex'; tex(b, it.tex, false); r.appendChild(b); }
          else r.textContent = it.label;
          r.onclick = () => { o.sel = ii; listPick(o); };
          L.appendChild(r);
        });
        box.appendChild(L);
        const cur = items[o.sel];
        if (cur && cur.hint) box.appendChild(Object.assign(document.createElement('div'), { className: 'phint', textContent: cur.hint }));
        box.querySelectorAll('.lt').forEach((t) => { t.onclick = () => { o.tab = +t.dataset.t; o.sel = 0; renderOv(); }; });
        setTimeout(() => { const s = L.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' }); }, 0);
      } else if (o.type === 'alert') {
        box.className = 'dlg';
        box.innerHTML = `<div class="dtt">${esc(o.title)}</div><div class="dmsg">${esc(o.msg).replace(/\n/g, '<br>')}</div>
          <div class="dbtn">${o.yes ? '<span class="b" data-a="no">Cancel</span>' : ''}<span class="b sel" data-a="ok">OK</span></div>`;
        box.querySelectorAll('.b').forEach((b) => { b.onclick = () => { closeOv(); if (b.dataset.a === 'ok' && o.yes) o.yes(); refresh(); }; });
      } else if (o.type === 'dlg') {
        box.className = 'dlg';
        let h = `<div class="dtt">${esc(o.title)}</div><div class="dform">`;
        o.fields.forEach((f, fi) => {
          let v = f.kind === 'choice' ? f.opts[f.value][1] : f.value;
          h += `<div class="drow"><span class="dl">${esc(f.label)}</span><span class="dv${fi === o.focus ? ' foc' : ''}" data-f="${fi}">${f.kind !== 'text' ? '◂ ' : ''}${esc(v)}${f.kind !== 'text' ? ' ▸' : (fi === o.focus ? '<i class="tc"></i>' : '')}</span></div>`;
        });
        h += `</div><div class="dbtn"><span class="b${o.focus === o.fields.length ? ' sel' : ''}" data-a="ok">OK</span><span class="b${o.focus === o.fields.length + 1 ? ' sel' : ''}" data-a="no">Cancel</span></div>`;
        box.innerHTML = h;
        box.querySelectorAll('.dv').forEach((d) => { d.onclick = () => { const fi = +d.dataset.f; if (o.focus === fi) dlgAdjust(o, 1); o.focus = fi; renderOv(); }; });
        box.querySelectorAll('.b').forEach((b) => { b.onclick = () => { if (b.dataset.a === 'ok') dlgOK(o); else closeOv(); }; });
      } else if (o.type === 'help') {
        box.className = 'lst help';
        box.innerHTML = `<div class="ttl">${esc(o.title)}</div><div class="lbody">${o.html}</div>`;
      }
      if (oi === S.ov.length - 1 || o.type !== 'menu') O.appendChild(box);
    });
    O.classList.toggle('on', S.ov.length > 0);
  }

  // ---------- 메뉴
  function openMenu(title, items) { openOv({ type: 'menu', title, levels: [{ items, sel: 0 }] }); }
  function menuKey(o, k) {
    const lv = o.levels[o.levels.length - 1];
    if (k === 'up') lv.sel = (lv.sel - 1 + lv.items.length) % lv.items.length;
    else if (k === 'down') lv.sel = (lv.sel + 1) % lv.items.length;
    else if (k === 'right' || k === 'enter' || k === 'click') { if (k !== 'right' || Array.isArray(lv.items[lv.sel][1])) return menuPick(o); }
    else if (k === 'left' || k === 'esc') { if (o.levels.length > 1) o.levels.pop(); else return closeOv(); }
    else {
      const ch = keyChar(k, false, true);
      const idx = ch ? LBL.indexOf(ch.toUpperCase()) : -1;
      if (idx >= 0 && idx < lv.items.length) { lv.sel = idx; return menuPick(o); }
      return;
    }
    renderOv();
  }
  function menuPick(o) {
    const lv = o.levels[o.levels.length - 1];
    const it = lv.items[lv.sel];
    if (Array.isArray(it[1])) { o.levels.push({ items: it[1], sel: 0 }); renderOv(); return; }
    closeAll();
    it[1]();
    refresh();
  }

  // ---------- 팔레트
  function openPal(title, items, cols) { openOv({ type: 'pal', title, items, cols: cols || 6, sel: 0 }); }
  function palKey(o, k) {
    const n = o.items.length, c = o.cols;
    if (k === 'left') o.sel = (o.sel - 1 + n) % n;
    else if (k === 'right') o.sel = (o.sel + 1) % n;
    else if (k === 'up') o.sel = (o.sel - c + n * c) % n;
    else if (k === 'down') o.sel = (o.sel + c) % n;
    else if (k === 'enter' || k === 'click') return palPick(o);
    else if (k === 'esc') return closeOv();
    renderOv();
  }
  function palPick(o) {
    const it = o.items[o.sel];
    closeOv();
    it.act();
    refresh();
  }

  // ---------- 목록 (카탈로그, 변수)
  function listItems(o) { return o.tabs ? o.tabs[o.tab].items : o.items; }
  function listKey(o, k, shift) {
    const items = listItems(o);
    const n = items.length;
    if (k === 'up') o.sel = Math.max(0, o.sel - 1);
    else if (k === 'down') o.sel = Math.min(n - 1, o.sel + 1);
    else if (k === 'left' && o.tabs) { o.tab = (o.tab - 1 + o.tabs.length) % o.tabs.length; o.sel = 0; }
    else if ((k === 'right' || k === 'tab') && o.tabs) { o.tab = (o.tab + 1) % o.tabs.length; o.sel = 0; }
    else if (k === 'enter' || k === 'click') return listPick(o);
    else if (k === 'esc') return closeOv();
    else {
      const ch = keyChar(k, shift, true);
      if (ch && /\d/.test(ch) && o.tabs) {
        const ti = o.tabs.findIndex((t) => t.key === ch);
        if (ti >= 0) { o.tab = ti; o.sel = 0; }
      } else if (ch && /[a-z]/i.test(ch)) {
        const i = items.findIndex((it) => !it.head && it.label.toLowerCase().startsWith(ch.toLowerCase()));
        if (i >= 0) o.sel = i;
      }
    }
    renderOv();
  }
  function listPick(o) {
    const it = listItems(o)[o.sel];
    if (!it || it.head) return;
    closeAll();
    it.act();
    refresh();
  }

  // ---------- 대화상자
  function openDlg(title, fields, onOK) { openOv({ type: 'dlg', title, fields, focus: 0, onOK }); }
  function dlgAdjust(o, d) {
    const f = o.fields[o.focus];
    if (!f) return;
    if (f.kind === 'num') f.value = Math.max(f.min, Math.min(f.max, f.value + d));
    else if (f.kind === 'choice') f.value = (f.value + d + f.opts.length) % f.opts.length;
  }
  function dlgOK(o) {
    closeOv();
    o.onOK(o.fields.map((f) => (f.kind === 'choice' ? f.opts[f.value][0] : f.value)));
    refresh();
  }
  function dlgKey(o, k, ctrl, shift) {
    const n = o.fields.length + 2;
    const f = o.fields[o.focus];
    if (k === 'tab' || k === 'down') o.focus = (o.focus + 1) % n;
    else if (k === 'up') o.focus = (o.focus - 1 + n) % n;
    else if (k === 'left' && f && f.kind !== 'text') dlgAdjust(o, -1);
    else if (k === 'right' && f && f.kind !== 'text') dlgAdjust(o, 1);
    else if (k === 'esc') return closeOv();
    else if (k === 'enter' || k === 'click') { if (o.focus === o.fields.length + 1) return closeOv(); return dlgOK(o); }
    else if (k === 'del' && f && f.kind === 'text') f.value = Array.from(f.value).slice(0, -1).join('');
    else {
      const ch = keyChar(k, shift, false, ctrl);
      if (ch && f) {
        if (f.kind === 'text') f.value += ch;
        else if (f.kind === 'num' && /\d/.test(ch)) f.value = Math.max(f.min, Math.min(f.max, +ch));
      }
    }
    renderOv();
  }

  function alertKey(o, k) {
    if (k === 'enter' || k === 'click') { closeOv(); if (o.yes) o.yes(); }
    else if (k === 'esc') closeOv();
  }

  function helpKey(o, k) {
    const b = $('#ovl .lbody');
    if (k === 'down') b.scrollTop += 24; else if (k === 'up') b.scrollTop -= 24;
    else if (k === 'esc' || k === 'enter' || k === 'click') closeOv();
  }

  // ================================================================ 키 입력 → 문자
  function keyChar(k, shift, plain, ctrl) {
    if (/^[0-9]$/.test(k)) return k;
    if (/^[a-z]$/.test(k)) return shift ? k.toUpperCase() : k;
    const m = { dot: '.', comma: ',', add: '+', sub: '−', mul: '×', div: '÷', eq: '=', lp: '(', rp: ')', space: ' ', neg: '-' };
    if (ctrl && k === 'space') return '_';
    if (m[k]) return plain && k === 'sub' ? '-' : m[k];
    return null;
  }

  // 편집기에 대한 키 동작 (계산 입력줄/그래프 입력줄 공용)
  function editKey(E, k, ctrl, shift) {
    const T = (s) => () => E.insertText(s);
    const N = (t, o) => () => E.insertNode(t, o);
    const map = ctrl ? {
      div: N('frac'), pow: N('root'), sq: N('sqrt'), exp: T('ln('), tenx: T('log('),
      lp: () => { E.insertText('[]'); E.left(); }, rp: () => { E.insertText('{}'); E.left(); },
      neg: T('ans'), pi: T('▸'), ee: T('ⅈ'), space: T('_'), comma: T(':'),
      var: T('→'), del: () => E.clear(), esc: () => E.undo(),
      eq: () => palRel(E), tmpl: T(':='), cat: () => palSym(E), trig: () => openHelp(),
      enter: null,
    } : {
      pow: N('pow'), sq: N('pow', { fill: ['2'], after: true }),
      exp: () => { E.insertText('ℯ'); E.insertNode('pow'); }, tenx: () => { E.insertText('10'); E.insertNode('pow'); },
      pi: T('π'), ee: T('ᴇ'), del: () => E.backspace(), tab: () => E.tab(),
      left: () => E.left(), right: () => E.right(),
      trig: () => palTrig(E), tmpl: () => palTmpl(E), qe: () => palPunct(E), flag: () => palUnits(E),
      cat: () => openCatalog(E),
    };
    if (map[k]) { map[k](); return true; }
    if (k === 'var' && !ctrl) { openVars(E); return true; }
    const ch = keyChar(k, shift, false, ctrl);
    if (ch) { E.insertText(ch); return true; }
    return false;
  }

  // ================================================================ 팔레트 정의
  function palRel(E) {
    const I = (s) => ({ label: s, act: () => E.insertText(s) });
    openPal('≠≥>', [I('='), I('≠'), I('<'), I('≤'), I('>'), I('≥'), { label: '|', hint: 'with (대입)', act: () => E.insertText('|') },
      { label: 'and', act: () => E.insertText(' and ') }, { label: ':=', act: () => E.insertText(':=') }, I('→'), I('▸'), I('°')], 6);
  }
  function palTrig(E) {
    const fs = ['sin', 'cos', 'tan', 'csc', 'sec', 'cot', 'sin⁻¹', 'cos⁻¹', 'tan⁻¹', 'csc⁻¹', 'sec⁻¹', 'cot⁻¹', 'sinh', 'cosh', 'tanh', 'sinh⁻¹', 'cosh⁻¹', 'tanh⁻¹'];
    openPal('trig', fs.map((f) => ({ label: f, act: () => E.insertText(f + '(') })), 6);
  }
  function palTmpl(E) {
    const N = (t, o) => () => E.insertNode(t, o);
    openPal('템플릿', [
      { tex: '\\frac{\\square}{\\square}', act: N('frac') },
      { tex: '\\square^{\\square}', act: N('pow') },
      { tex: '\\sqrt{\\square}', act: N('sqrt') },
      { tex: '\\sqrt[\\square]{\\square}', act: N('root') },
      { tex: 'e^{\\square}', act: () => { E.insertText('ℯ'); E.insertNode('pow'); } },
      { tex: '\\log_{\\square}\\square', act: N('logb') },
      { tex: '\\begin{cases}\\square\\\\\\square\\end{cases}', act: N('sys', { r: 2 }), hint: '연립방정식 2개' },
      { tex: '\\begin{cases}\\square\\\\[-2pt]\\vdots\\end{cases}', act: () => dlgSys(E, null), hint: '연립방정식 n개' },
      { tex: '\\left|\\square\\right|', act: N('abs') },
      { tex: '\\begin{bmatrix}\\square&\\square\\\\\\square&\\square\\end{bmatrix}', act: N('mat', { r: 2, c: 2 }) },
      { tex: '\\begin{bmatrix}\\square&\\square\\end{bmatrix}', act: N('mat', { r: 1, c: 2 }) },
      { tex: '\\begin{bmatrix}\\square\\\\\\square\\end{bmatrix}', act: N('mat', { r: 2, c: 1 }) },
      { tex: '\\begin{bmatrix}\\square&\\cdot\\\\\\cdot&\\square\\end{bmatrix}', act: () => dlgMat(E), hint: '행렬 m×n' },
      { tex: '\\sum_{\\square}^{\\square}\\square', act: N('sum') },
      { tex: '\\prod_{\\square}^{\\square}\\square', act: N('prod') },
      { tex: '\\tfrac{d}{d\\square}(\\square)', act: N('dd') },
      { tex: '\\tfrac{d^{\\square}}{d\\square^{\\square}}', act: N('ddn') },
      { tex: '\\int_{\\square}^{\\square}\\square', act: N('intd') },
      { tex: '\\int\\square', act: N('inti') },
      { tex: '\\lim_{\\square\\to\\square}', act: N('lim') },
    ], 5);
  }
  function palSym(E) {
    const syms = '∞ ° ′ ᵀ ▸ → π ℯ ⅈ _ ! ≠ α β γ δ ε ζ η θ κ λ μ ν ξ ρ σ τ φ χ ψ ω Γ Δ Θ Λ Σ Φ Ψ Ω'.split(' ');
    openPal('∞β°', syms.map((s) => ({ label: s, act: () => E.insertText(s === '′' ? "'" : s) })), 8);
  }
  function palPunct(E) {
    const syms = ['?', '!', "'", '"', ':', ';', '#', '%', '&', '@', '$', '~', '\\', '_'];
    openPal('?!▸', syms.map((s) => ({ label: s, act: () => E.insertText(s) })), 7);
  }
  const UNITS = [
    ['힘', ['kN', 'N', 'MN', 'tf', 'kgf']], ['길이', ['m', 'cm', 'mm', 'km']],
    ['응력', ['MPa', 'kPa', 'Pa', 'GPa']], ['질량', ['kg', 't', 'g']],
    ['시간', ['s', 'min', 'h', 'Hz']], ['기타', ['J', 'W', 'rad', 'deg', 'K']],
  ];
  function palUnits(E) {
    const items = [];
    UNITS.forEach(([, us]) => us.forEach((u) => items.push({ label: u, hint: '_' + u, act: () => E.insertText('_' + u) })));
    items.push({ label: '▸', hint: '단위 변환: 식▸_mm', act: () => E.insertText('▸') });
    openPal('단위', items, 6);
  }

  function dlgMat(E) {
    openDlg('Create a Matrix', [
      { label: 'Number of rows', kind: 'num', value: 2, min: 1, max: 9 },
      { label: 'Number of columns', kind: 'num', value: 2, min: 1, max: 9 },
    ], ([r, c]) => E.insertNode('mat', { r, c }));
  }
  function dlgSys(E, fn) {
    openDlg(fn ? (fn === 'linSolve' ? 'Solve System of Linear Equations' : 'Solve System of Equations') : 'System of Equations', [
      { label: 'Number of equations', kind: 'num', value: 2, min: 1, max: 9 },
      ...(fn ? [{ label: 'Variables', kind: 'text', value: 'x,y' }] : []),
    ], ([n, vars]) => {
      if (fn) E.insertText(fn + '(');
      E.insertNode('sys', { r: n });
      if (fn) {
        const nd = E.cur.row.parent.node;
        // 변수 목록을 틀 뒤에 붙임
        const pr = nd.parentRow, pi = pr.items.indexOf(nd);
        const tail = Array.from(',{' + vars + '})');
        pr.items.splice(pi + 1, 0, ...tail);
      }
    });
  }

  // ================================================================ 메뉴 정의 (Calculator)
  function I(s) { return () => ed.insertText(s); }
  function Nd(t, o) { return () => ed.insertNode(t, o); }
  function calcMenu() {
    return [
      ['Actions', [
        ['Define', I('Define ')],
        ['Recall Definition', () => openVars(ed)],
        ['Delete Variable', I('DelVar ')],
        ['Clear a-z...', () => confirmBox('Clear a-z', '저장된 변수와 함수를 모두 지울까요?', clearVars)],
        ['Clear History', () => confirmBox('Clear History', '계산 기록을 모두 지울까요?', () => { S.hist = []; saveHist(); renderHist(); })],
        ['Library', () => openCatalog(ed, 3)],
      ]],
      ['Number', [
        ['Convert to Decimal', I('▸Decimal')],
        ['Approximate to Fraction', I('exact(')],
        ['Factor', I('factor(')],
        ['Least Common Multiple', I('lcm(')],
        ['Greatest Common Divisor', I('gcd(')],
        ['Remainder', I('remain(')],
        ['Fraction Tools', [['Proper Fraction', I('propFrac(')], ['Get Numerator', I('getNum(')], ['Get Denominator', I('getDenom(')]]],
        ['Number Tools', [['Round', I('round(')], ['Integer Part', I('iPart(')], ['Fractional Part', I('fPart(')], ['Sign', I('sign(')], ['Floor', I('floor(')], ['Ceiling', I('ceiling(')]]],
        ['Complex Number Tools', [['Real Part', I('real(')], ['Imaginary Part', I('imag(')], ['Conjugate', I('conj(')], ['Magnitude', I('abs(')], ['Argument', I('angle(')]]],
      ]],
      ['Algebra', [
        ['Solve', I('solve(')],
        ['Factor', I('factor(')],
        ['Expand', I('expand(')],
        ['Zeros', I('zeros(')],
        ['Complete the Square', I('completeSquare(')],
        ['Numerical Solve', I('nSolve(')],
        ['Solve System of Equations', [
          ['Solve System of Equations...', () => dlgSys(ed, 'solve')],
          ['Solve System of Linear Equations...', () => dlgSys(ed, 'linSolve')],
        ]],
        ['Polynomial Tools', [['Find Roots of Polynomial', I('zeros(')], ['Remainder of Polynomial', I('polyRemainder(')], ['Quotient of Polynomial', I('polyQuotient(')], ['GCD of Polynomials', I('polyGcd(')], ['Coefficients of Polynomial', I('polyCoeffs(')], ['Degree of Polynomial', I('polyDegree(')]]],
        ['Fraction Tools', [['Proper Fraction', I('propFrac(')], ['Get Numerator', I('getNum(')], ['Get Denominator', I('getDenom(')], ['Common Denominator', I('comDenom(')]]],
        ['Convert Expression', [['Simplify', I('simplify(')], ['Partial Fraction', I('partfrac(')], ['Collect Terms', I('collect(')]]],
        ['Trigonometry', [['Expand', I('tExpand(')], ['Collect', I('tCollect(')]]],
        ['Complex', [['Solve', I('cSolve(')], ['Factor', I('cFactor(')], ['Zeros', I('cZeros(')]]],
      ]],
      ['Calculus', [
        ['Derivative', Nd('dd', { fill: ['x'], slot: 1 })],
        ['Derivative at a Point...', () => { ed.insertNode('dd', { fill: ['x'], slot: 1 }); const nd = ed.cur.row.parent.node; const pr = nd.parentRow; pr.items.splice(pr.items.indexOf(nd) + 1, 0, ...Array.from('|x=')); }],
        ['Integral', Nd('intd')],
        ['Limit', Nd('lim', { fill: ['x'], slot: 1 })],
        ['Sum', Nd('sum', { fill: ['k'], slot: 1 })],
        ['Product', Nd('prod', { fill: ['k'], slot: 1 })],
        ['Function Minimum', I('fMin(')],
        ['Function Maximum', I('fMax(')],
        ['Tangent Line', I('tangentLine(')],
        ['Normal Line', I('normalLine(')],
        ['Arc Length', I('arcLen(')],
        ['Series', [['Taylor Polynomial', I('taylor(')]]],
        ['Differential Equation Solver', I('deSolve(')],
        ['Implicit Differentiation', I('impDif(')],
        ['Numerical Calculations', [['Numerical Integral', I('nInt(')], ['Numerical Function Minimum', I('fMin(')], ['Numerical Function Maximum', I('fMax(')]]],
      ]],
      ['Probability', [
        ['Factorial (!)', I('!')], ['Permutations', I('nPr(')], ['Combinations', I('nCr(')],
        ['Distributions', [['Normal Pdf', I('normPdf(')], ['Normal Cdf', I('normCdf(')], ['Inverse Normal', I('invNorm(')], ['Binomial Pdf', I('binomPdf(')], ['Binomial Cdf', I('binomCdf(')]]],
      ]],
      ['Statistics', [
        ['Mean', I('mean(')], ['Median', I('median(')], ['Sample Std Dev', I('stDevSamp(')], ['Population Std Dev', I('stDevPop(')],
        ['Sample Variance', I('varSamp(')], ['Sum of Elements', I('sum(')],
      ]],
      ['Matrix & Vector', [
        ['Create', [['Matrix...', () => dlgMat(ed)], ['Zero Matrix', I('newMat(')], ['Identity', I('identity(')]]],
        ['Transpose', I('ᵀ')],
        ['Determinant', I('det(')],
        ['Row-Echelon Form', I('ref(')],
        ['Reduced Row-Echelon Form', I('rref(')],
        ['Simultaneous', I('simult(')],
        ['Norms', [['Norm', I('norm(')]]],
        ['Dimensions', [['Dimension', I('dim(')]]],
        ['Advanced', [['Eigenvalues', I('eigVl(')], ['Eigenvectors', I('eigVc(')], ['Characteristic Polynomial', I('charPoly(')], ['Trace', I('trace(')], ['Rank', I('rank(')]]],
        ['Vector', [['Unit Vector', I('unitV(')], ['Cross Product', I('crossP(')], ['Dot Product', I('dotP(')]]],
      ]],
      ['Units', UNITS.map(([g, us]) => [g, us.map((u) => ['_' + u, I('_' + u)])]).concat([['Convert ▸', I('▸')]])],
      ['Functions & Programs', [['Define', I('Define ')], ['Recall Definition', () => openVars(ed)], ['Delete Variable', I('DelVar ')]]],
    ];
  }

  async function clearVars() {
    S.defs = []; LS.set('defs', []);
    try { await engine.call('reset', []); } catch (e) {}
    S.hist.push({ inJ: Array.from('Clear a-z'), out: 'Done', tex: '\\text{Done}' });
    saveHist(); renderHist();
  }

  // ---------- doc / home 메뉴
  function docMenu() {
    openMenu('doc', [
      ['Settings...', openSettings],
      ['Clear History', () => confirmBox('Clear History', '계산 기록을 모두 지울까요?', () => { S.hist = []; saveHist(); renderHist(); })],
      ['Clear a-z...', () => confirmBox('Clear a-z', '저장된 변수와 함수를 모두 지울까요?', clearVars)],
      ['Restart Engine', () => engine.restart()],
      ['Help (키 안내)', openHelp],
    ]);
  }
  // ---------- Home 화면 (전원 켜면 처음 나오는 화면)
  let homeSel = 0, lastMode = null;
  const HOME_ACT = [
    () => openScratch(),
    () => setMode('graph'),
    () => openMenu('New Document', [['Add Calculator', () => setMode('calc')], ['Add Graphs', () => setMode('graph')]]),
    () => setMode(lastMode || 'calc'),
    () => setMode(lastMode || 'calc'),
    () => setMode(lastMode || 'calc'),
    openSettings,
  ];
  function goHome() { closeAll(); if (S.scratch) closeScratch(true); setMode('home'); }

  // ---------- Scratchpad (문서 위에 뜨는 따로 쓰는 계산 창)
  let docSave = null;
  function openScratch() {
    if (S.scratch) return;
    closeAll();
    docSave = { mode: S.mode, hist: S.hist, ed: ed.toJSON(), sel: S.sel };
    S.scratch = true;
    S.hist = LS.get('shist', []); S.sel = null;
    ed.fromJSON(LS.get('sed', []));
    $('#scr').classList.add('scratch');
    showMode('calc');
    renderHist();
  }
  function closeScratch(silent) {
    if (!S.scratch) return;
    if (S.hist.some((h) => h.pending)) return;
    closeAll();
    LS.set('sed', ed.toJSON());
    saveHist();
    S.scratch = false;
    $('#scr').classList.remove('scratch');
    S.hist = docSave.hist; S.sel = docSave.sel; ed.fromJSON(docSave.ed);
    const m = docSave.mode; docSave = null;
    if (!silent) { setMode(m); renderHist(); }
  }
  function toggleScratch() { if (S.scratch) closeScratch(); else openScratch(); }

  // ---------- 페이지 (1.1 Calculator, 1.2 Graphs)
  function pageSorter() {
    openMenu('Page Sorter', [['1.1  Calculator', () => setMode('calc')], ['1.2  Graphs', () => setMode('graph')]]);
    const o = top(); o.levels[0].sel = S.mode === 'graph' ? 1 : 0;
  }
  function renderHome() {
    document.querySelectorAll('#homeApp [data-i]').forEach((el) => el.classList.toggle('sel', +el.dataset.i === homeSel));
    $('#hfoot').textContent = engine.ready ? '' : '계산 엔진 준비 중…';
  }
  function homeKey(k) {
    const L = homeSel < 2;
    if (k === 'up') homeSel = L ? (homeSel + 1) % 2 : homeSel === 2 ? 6 : homeSel - 1;
    else if (k === 'down') homeSel = L ? (homeSel + 1) % 2 : homeSel === 6 ? 2 : homeSel + 1;
    else if (k === 'left' || k === 'right' || k === 'tab') homeSel = L ? 2 : 0;
    else if (k === 'enter' || k === 'click') return HOME_ACT[homeSel]();
    else if (k === 'a' || k === 'b') return HOME_ACT[k === 'a' ? 0 : 1]();
    else if (/^[1-5]$/.test(k)) return HOME_ACT[+k + 1]();
    else if (k === 'esc' && lastMode) return setMode(lastMode);
    renderHome();
  }

  function openSettings() {
    const dig = [6, 8, 10, 12, 15];
    openDlg('Document Settings', [
      { label: 'Display Digits', kind: 'choice', value: Math.max(0, dig.indexOf(S.set.digits)), opts: dig.map((d) => [d, 'Float ' + d]) },
      { label: 'Angle', kind: 'choice', value: S.set.deg ? 1 : 0, opts: [[false, 'Radian'], [true, 'Degree']] },
      { label: 'Calculation Mode', kind: 'choice', value: ['auto', 'exact', 'approx'].indexOf(S.set.calc), opts: [['auto', 'Auto'], ['exact', 'Exact'], ['approx', 'Approximate']] },
    ], async ([digits, deg, calc]) => {
      Object.assign(S.set, { digits, deg, calc });
      LS.set('settings', S.set);
      renderStatus();
      try {
        await engine.call('set_setting', ['digits', digits]);
        await engine.call('set_setting', ['deg', deg]);
        await engine.call('set_setting', ['approx', calc === 'approx']);
        await engine.call('set_setting', ['exact', calc === 'exact']);
      } catch (e) {}
    });
  }

  // ---------- 변수 목록 (var)
  async function openVars(E) {
    let vars = [];
    try { vars = JSON.parse(await engine.call('list_vars', [])); } catch (e) {}
    const items = vars.length ? vars.map(([k, v]) => ({ label: k, hint: v, act: () => E.insertText(k) }))
      : [{ label: '(저장된 변수 없음)', head: true }];
    openOv({ type: 'list', title: 'var — 저장된 변수', items, sel: 0 });
  }

  // ---------- 카탈로그
  const CAT = [
    ['abs(', 'abs(Value)'], ['angle(', 'angle(Value)'], ['approx(', 'approx(Expr)'], ['arcLen(', 'arcLen(Expr, Var, Start, End)'],
    ['binomCdf(', 'binomCdf(n, p, lo, hi)'], ['binomPdf(', 'binomPdf(n, p, k)'], ['cFactor(', 'cFactor(Expr)'],
    ['ceiling(', 'ceiling(Value)'], ['charPoly(', 'charPoly(Matrix)'], ['comDenom(', 'comDenom(Expr)'], ['completeSquare(', 'completeSquare(Expr, Var)'],
    ['conj(', 'conj(Value)'], ['convert(', 'convert(Expr, _unit)'], ['cos(', 'cos(Value)'], ['crossP(', 'crossP(Vec1, Vec2)'],
    ['cSolve(', 'cSolve(Equation, Var)'], ['cZeros(', 'cZeros(Expr, Var)'], ['Define ', 'Define f(x)=Expr'], ['DelVar ', 'DelVar Var'],
    ['deSolve(', "deSolve(ODE and cond, Indep, Dep)  예: deSolve(y''+y=0 and y(0)=1, x, y)"], ['det(', 'det(Matrix)'],
    ['dim(', 'dim(Matrix)'], ['dotP(', 'dotP(Vec1, Vec2)'], ['eigVc(', 'eigVc(Matrix)'], ['eigVl(', 'eigVl(Matrix)'],
    ['exact(', 'exact(Expr)'], ['expand(', 'expand(Expr)'], ['factor(', 'factor(Expr)'], ['floor(', 'floor(Value)'],
    ['fMax(', 'fMax(Expr, Var)'], ['fMin(', 'fMin(Expr, Var)'], ['fPart(', 'fPart(Value)'], ['gcd(', 'gcd(a, b)'],
    ['getDenom(', 'getDenom(Expr)'], ['getNum(', 'getNum(Expr)'], ['identity(', 'identity(n)'], ['impDif(', 'impDif(Equation, x, y)'],
    ['invNorm(', 'invNorm(p, μ, σ)'], ['iPart(', 'iPart(Value)'], ['lcm(', 'lcm(a, b)'], ['limit(', 'limit(Expr, Var, Point)'],
    ['linSolve(', 'linSolve({eq1, eq2}, {x, y})'], ['ln(', 'ln(Value)'], ['log(', 'log(Value [, Base])'], ['max(', 'max(a, b)'],
    ['mean(', 'mean({List})'], ['median(', 'median({List})'], ['min(', 'min(a, b)'], ['nCr(', 'nCr(n, r)'], ['newMat(', 'newMat(rows, cols)'],
    ['nInt(', 'nInt(Expr, Var, Lower, Upper)'], ['norm(', 'norm(Matrix)'], ['normalLine(', 'normalLine(Expr, Var, Point)'],
    ['normCdf(', 'normCdf(lo, hi, μ, σ)'], ['normPdf(', 'normPdf(x, μ, σ)'], ['nPr(', 'nPr(n, r)'],
    ['nSolve(', 'nSolve(Equation, Var [=Guess])'], ['partfrac(', 'partfrac(Expr)'], ['polyCoeffs(', 'polyCoeffs(Poly, Var)'],
    ['polyDegree(', 'polyDegree(Poly, Var)'], ['polyGcd(', 'polyGcd(Poly1, Poly2)'], ['polyQuotient(', 'polyQuotient(Poly1, Poly2, Var)'],
    ['polyRemainder(', 'polyRemainder(Poly1, Poly2, Var)'], ['propFrac(', 'propFrac(Value)'], ['rank(', 'rank(Matrix)'],
    ['real(', 'real(Value)'], ['ref(', 'ref(Matrix)'], ['remain(', 'remain(a, b)'], ['root(', 'root(Value, n)'], ['round(', 'round(Value [, digits])'],
    ['rref(', 'rref(Matrix)'], ['sign(', 'sign(Value)'], ['simplify(', 'simplify(Expr)'], ['simult(', 'simult(Matrix A, Vector b)'],
    ['sin(', 'sin(Value)'], ['solve(', 'solve(Equation, Var)'], ['sqrt(', 'sqrt(Value)'], ['stDevPop(', 'stDevPop({List})'],
    ['stDevSamp(', 'stDevSamp({List})'], ['sum(', 'sum({List})'], ['tan(', 'tan(Value)'], ['tangentLine(', 'tangentLine(Expr, Var, Point)'],
    ['taylor(', 'taylor(Expr, Var, Order [, Point])'], ['tCollect(', 'tCollect(Expr)'], ['tExpand(', 'tExpand(Expr)'],
    ['trace(', 'trace(Matrix)'], ['unitV(', 'unitV(Vector)'], ['varPop(', 'varPop({List})'], ['varSamp(', 'varSamp({List})'],
    ['zeros(', 'zeros(Expr, Var)'],
  ];
  function openCatalog(E, tab) {
    const all = CAT.map(([ins, hint]) => ({ label: ins, hint, act: () => E.insertText(ins) }));
    const units = [];
    UNITS.forEach(([g, us]) => { units.push({ label: g, head: true }); us.forEach((u) => units.push({ label: '_' + u, act: () => E.insertText('_' + u) })); });
    const syms = '∞ ° ᵀ ▸ → π ℯ ⅈ ≠ ≤ ≥ α β γ δ ε θ λ μ ν ρ σ τ φ ω Δ Σ Ω'.split(' ').map((s) => ({ label: s, act: () => E.insertText(s) }));
    const lib = [];
    (window.FORMULAS || []).forEach((g) => {
      lib.push({ label: g.g, head: true });
      g.items.forEach((it) => lib.push({ label: it.t, tex: it.tex, hint: it.f, act: () => E.insertLinear(it.f) }));
    });
    openOv({
      type: 'list', title: '📖 Catalog', tab: tab || 0, sel: 0,
      tabs: [{ key: '1', name: '1 함수', items: all }, { key: '3', name: '3 단위', items: units },
        { key: '4', name: '4 기호', items: syms }, { key: '5', name: '5 구조공식', items: lib }],
    });
  }

  function openHelp() {
    openOv({
      type: 'help', title: '키 안내', html: `
      <table>
      <tr><td>ctrl ÷</td><td>분수 틀</td></tr>
      <tr><td>ctrl enter</td><td>≈ 근사값(소수)으로 계산</td></tr>
      <tr><td>ctrl (−)</td><td>ans (직전 결과)</td></tr>
      <tr><td>ctrl x²  /  ctrl ^</td><td>√ / ⁿ√</td></tr>
      <tr><td>ctrl eˣ / ctrl 10ˣ</td><td>ln / log</td></tr>
      <tr><td>ctrl =</td><td>≠ ≤ ≥ | (with) and :=</td></tr>
      <tr><td>ctrl var</td><td>→ (저장, sto→)</td></tr>
      <tr><td>ctrl del</td><td>입력줄 지우기</td></tr>
      <tr><td>ctrl esc</td><td>되돌리기(undo)</td></tr>
      <tr><td>ctrl ⊞ / ctrl 📖</td><td>:= / ∞β° 기호·그리스 문자</td></tr>
      <tr><td>ctrl trig</td><td>이 키 안내 (?)</td></tr>
      <tr><td>ctrl doc</td><td>페이지 추가 (+page)</td></tr>
      <tr><td>ctrl ( / ctrl )</td><td>[ ] / { }</td></tr>
      <tr><td>ctrl ␣</td><td>_ (단위 앞에 붙임)</td></tr>
      <tr><td>ctrl π▸</td><td>▸ 변환 (예: 식▸_mm, 식▸Decimal)</td></tr>
      <tr><td>ctrl EE</td><td>ⅈ (허수)</td></tr>
      <tr><td>⚑▸</td><td>단위 팔레트 (kN, mm, MPa …)</td></tr>
      <tr><td>↵</td><td>enter 와 같음</td></tr>
      <tr><td>tab</td><td>틀의 다음 빈칸으로</td></tr>
      <tr><td>▲ (터치패드 위)</td><td>이전 기록 선택 → enter 로 붙여넣기</td></tr>
      <tr><td>menu</td><td>3 Algebra, 4 Calculus, 7 Matrix … (숫자키로 바로 선택)</td></tr>
      <tr><td>doc</td><td>설정, 기록/변수 지우기</td></tr>
      <tr><td>⌂ on</td><td>Home 화면 (다시 누르면 돌아감)</td></tr>
      <tr><td>계산기 모양 키</td><td>Scratchpad 창 열기/닫기 (따로 쓰는 계산 창)</td></tr>
      <tr><td>터치패드 문지르기</td><td>화면 포인터 이동 → 가운데 눌러 클릭</td></tr>
      <tr><td>ctrl ◀ / ctrl ▶</td><td>이전 / 다음 페이지 (1.1 Calculator ↔ 1.2 Graphs)</td></tr>
      <tr><td>ctrl ▲</td><td>페이지 목록 (Page Sorter)</td></tr>
      <tr><td>shift</td><td>대문자 (두 번: 고정)</td></tr>
      </table>
      <p>글자 e, i 는 변수입니다. 자연상수는 eˣ 키(ℯ), 허수는 ctrl EE(ⅈ).<br>
      EI 처럼 붙여 쓴 글자는 변수 하나입니다. 곱은 E×I.<br>
      예) menu 3 1 → solve( … ,x)<br>
      예) deSolve(y''=−w·x and y(0)=0, x, y)</p>` });
  }

  // ================================================================ 그래프
  const GCOL = ['#1f5fd6', '#d23c2e', '#178a4c', '#8b3fc9', '#c98a00'];
  const gdata = [];
  let trace = null;   // {f, i}
  function setMode(m) {
    if (S.scratch && m !== 'calc') closeScratch(true);
    if (m !== 'home' && !S.scratch) lastMode = m;
    showMode(m);
  }
  function showMode(m) {
    S.mode = m;
    $('#calcApp').hidden = m !== 'calc';
    $('#graphApp').hidden = m !== 'graph';
    $('#homeApp').hidden = m !== 'home';
    $('.dname').textContent = m === 'home' ? 'Home' : S.scratch ? 'Scratchpad' : '*Unsaved';
    $('#ptab').hidden = m === 'home' || S.scratch;
    document.querySelectorAll('#ptab .pt').forEach((t) => t.classList.toggle('on', t.dataset.p === m));
    if (m === 'home') { renderHome(); return; }
    if (m === 'graph') { loadGraphEntry(); setTimeout(plotAll, 0); }
    refresh();
  }
  function loadGraphEntry() {
    const f = S.graph.fs[S.graph.cur];
    if (f) ged.fromJSON(f); else ged.clear();
    $('#glabel').textContent = `f${S.graph.cur + 1}(x)=`;
  }
  async function plotAll() {
    gdata.length = 0;
    const { x0, x1 } = S.graph.win;
    for (let k = 0; k < S.graph.fs.length; k++) {
      const f = S.graph.fs[k];
      if (!f || !f.length) { gdata[k] = null; continue; }
      try {
        const r = JSON.parse(await engine.call('numeric_samples', [MathEditor.textOf(f), 'x', x0, x1, 320]));
        gdata[k] = r.error ? null : r.ys;
        if (r.error) alertBox('Error', `f${k + 1}: ${r.error}`);
      } catch (e) { gdata[k] = null; }
    }
    drawGraph();
  }
  function drawGraph() {
    const cv = $('#gcv');
    const W = 320, Hh = cv.clientHeight || 190;
    const k = scale() * (window.devicePixelRatio || 1);
    cv.width = W * k; cv.height = Hh * k;
    const g = cv.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, Hh);
    const { x0, x1, y0, y1 } = S.graph.win;
    const sx = (x) => (x - x0) / (x1 - x0) * W, sy = (y) => Hh - (y - y0) / (y1 - y0) * Hh;
    // 눈금
    const tick = (a, b) => { const r = (b - a) / 10; const p = Math.pow(10, Math.floor(Math.log10(r))); const m = r / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
    const tx = tick(x0, x1), ty = tick(y0, y1);
    g.strokeStyle = '#000'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, sy(0) + 0.5); g.lineTo(W, sy(0) + 0.5); g.moveTo(sx(0) + 0.5, 0); g.lineTo(sx(0) + 0.5, Hh); g.stroke();
    g.beginPath();
    for (let x = Math.ceil(x0 / tx) * tx; x <= x1; x += tx) { g.moveTo(sx(x) + 0.5, sy(0) - 2); g.lineTo(sx(x) + 0.5, sy(0) + 3); }
    for (let y = Math.ceil(y0 / ty) * ty; y <= y1; y += ty) { g.moveTo(sx(0) - 2, sy(y) + 0.5); g.lineTo(sx(0) + 3, sy(y) + 0.5); }
    g.stroke();
    g.fillStyle = '#000'; g.font = '8px sans-serif';
    g.fillText(fmtN(x1), W - 18, sy(0) - 4); g.fillText(fmtN(y1), sx(0) + 4, 9);
    gdata.forEach((ys, f) => {
      if (!ys) return;
      g.strokeStyle = GCOL[f % 5]; g.lineWidth = 1.5; g.beginPath();
      let pen = false;
      const n = ys.length - 1;
      ys.forEach((y, i) => {
        const x = x0 + (x1 - x0) * i / n;
        if (y == null || !isFinite(y) || Math.abs(sy(y)) > 5000) { pen = false; return; }
        pen ? g.lineTo(sx(x), sy(y)) : g.moveTo(sx(x), sy(y));
        pen = true;
      });
      g.stroke();
      // 함수 이름표
      const lab = `f${f + 1}(x)`;
      g.fillStyle = GCOL[f % 5]; g.font = '9px sans-serif';
      const li = Math.round(n * 0.85), ly = ys[li];
      if (ly != null && isFinite(ly)) g.fillText(lab, Math.min(W - 30, sx(x0 + (x1 - x0) * 0.85)), Math.max(10, Math.min(Hh - 4, sy(ly) - 4)));
    });
    const T = $('#gtrace');
    if (trace && gdata[trace.f]) {
      const ys = gdata[trace.f], n = ys.length - 1;
      const x = x0 + (x1 - x0) * trace.i / n, y = ys[trace.i];
      if (y != null) {
        g.fillStyle = GCOL[trace.f % 5];
        g.beginPath(); g.arc(sx(x), sy(y), 3, 0, 7); g.fill();
        g.strokeStyle = '#555'; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(sx(x), sy(y)); g.lineTo(sx(x), sy(0)); g.stroke(); g.setLineDash([]);
      }
      T.hidden = false;
      T.textContent = `f${trace.f + 1}  x: ${fmtN(x)}   y: ${y == null ? 'undef' : fmtN(y)}`;
    } else T.hidden = true;
  }
  function fmtN(v) { return Math.abs(v) < 1e-10 ? '0' : String(+v.toPrecision(6)); }

  function graphMenu() {
    openMenu('menu', [
      ['Actions', [['Delete All Functions', () => { S.graph.fs = []; S.graph.cur = 0; LS.set('graph', S.graph); loadGraphEntry(); plotAll(); }], ['Calculator 로', () => setMode('calc')]]],
      ['View', [['Next function (f+1)', () => switchF(1)], ['Previous function', () => switchF(-1)]]],
      ['Window / Zoom', [
        ['Window Settings...', winDlg],
        ['Zoom - Standard', () => setWin(-10, 10, -6.67, 6.67)],
        ['Zoom - In', () => zoom(0.5)],
        ['Zoom - Out', () => zoom(2)],
        ['Zoom - Fit', zoomFit],
        ['Zoom - Trig', () => setWin(-4 * Math.PI, 4 * Math.PI, -4, 4)],
      ]],
      ['Trace', [['Graph Trace', startTrace]]],
      ['Analyze Graph', [['Zero', () => analyze('zero')], ['Minimum', () => analyze('min')], ['Maximum', () => analyze('max')]]],
    ]);
  }
  function switchF(d) { S.graph.cur = Math.max(0, Math.min(4, S.graph.cur + d)); loadGraphEntry(); refresh(); }
  function setWin(x0, x1, y0, y1) { S.graph.win = { x0, x1, y0, y1 }; LS.set('graph', S.graph); plotAll(); }
  function zoom(f) { const w = S.graph.win, cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2; setWin(cx - (cx - w.x0) * f, cx + (w.x1 - cx) * f, cy - (cy - w.y0) * f, cy + (w.y1 - cy) * f); }
  function pan(dx, dy) { const w = S.graph.win, ax = (w.x1 - w.x0) * 0.1 * dx, ay = (w.y1 - w.y0) * 0.1 * dy; setWin(w.x0 + ax, w.x1 + ax, w.y0 + ay, w.y1 + ay); }
  function zoomFit() {
    let lo = Infinity, hi = -Infinity;
    gdata.forEach((ys) => ys && ys.forEach((y) => { if (y != null && isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y); } }));
    if (!isFinite(lo)) return;
    if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const p = (hi - lo) * 0.08;
    S.graph.win.y0 = lo - p; S.graph.win.y1 = hi + p; LS.set('graph', S.graph); drawGraph();
  }
  function winDlg() {
    const w = S.graph.win;
    openDlg('Window Settings', [
      { label: 'XMin', kind: 'text', value: fmtN(w.x0) }, { label: 'XMax', kind: 'text', value: fmtN(w.x1) },
      { label: 'YMin', kind: 'text', value: fmtN(w.y0) }, { label: 'YMax', kind: 'text', value: fmtN(w.y1) },
    ], (v) => {
      const n = v.map((s) => parseFloat(String(s).replace('−', '-')));
      if (n.some((x) => !isFinite(x)) || n[1] <= n[0] || n[3] <= n[2]) { alertBox('Error', '창 범위를 확인하세요'); return; }
      setWin(...n);
    });
  }
  function startTrace() {
    const f = gdata.findIndex((d) => d);
    if (f < 0) { alertBox('Trace', '그려진 함수가 없습니다'); return; }
    trace = { f, i: Math.round(gdata[f].length / 2) };
    drawGraph();
  }
  async function analyze(kind) {
    const f = S.graph.cur < S.graph.fs.length && gdata[S.graph.cur] ? S.graph.cur : gdata.findIndex((d) => d);
    if (f < 0) { alertBox('Analyze', '그려진 함수가 없습니다'); return; }
    const ys = gdata[f], n = ys.length - 1, { x0, x1 } = S.graph.win;
    const X = (i) => x0 + (x1 - x0) * i / n;
    const ftxt = MathEditor.textOf(S.graph.fs[f]);
    let res = [];
    if (kind === 'zero') {
      for (let i = 0; i < n; i++) {
        const a = ys[i], b = ys[i + 1];
        if (a == null || b == null) continue;
        if (a === 0 || a * b < 0) {
          try {
            const r = JSON.parse(await engine.call('run', [`nSolve(${ftxt}=0, x, ${X(i)}, ${X(i + 1)})`, true]));
            if (!r.error) res.push(r.out.replace(/^x = /, ''));
          } catch (e) {}
          if (res.length >= 6) break;
        }
      }
    } else {
      let best = -1;
      ys.forEach((y, i) => { if (y != null && (best < 0 || (kind === 'min' ? y < ys[best] : y > ys[best]))) best = i; });
      if (best >= 0) {
        const lo = X(Math.max(0, best - 2)), hi = X(Math.min(n, best + 2));
        try {
          const r = JSON.parse(await engine.call('run', [`${kind === 'min' ? 'fMin' : 'fMax'}(${ftxt}, x, ${lo}, ${hi})`, true]));
          const xs = r.error ? fmtN(X(best)) : r.out.replace(/^x = /, '');
          const yv = JSON.parse(await engine.call('run', [`(${ftxt}) | x=${xs}`, true]));
          res.push(`x = ${xs}, y = ${yv.out || fmtN(ys[best])}`);
        } catch (e) { res.push(`x ≈ ${fmtN(X(best))}, y ≈ ${fmtN(ys[best])}`); }
      }
    }
    alertBox(kind === 'zero' ? 'Zero' : kind === 'min' ? 'Minimum' : 'Maximum',
      (`f${f + 1}(x)\n`) + (res.length ? res.map((r) => (kind === 'zero' ? 'x = ' + r : r)).join('\n') : '창 안에서 찾지 못했습니다'));
  }

  async function graphEnter() {
    if (ged.isEmpty()) return;
    const k = S.graph.cur;
    S.graph.fs[k] = ged.toJSON();
    LS.set('graph', S.graph);
    // 계산기에서도 f1(x) 로 쓸 수 있게 정의
    const line = `f${k + 1}(x):=` + ged.toText();
    try { const r = JSON.parse(await engine.call('run', [line, false])); if (!r.error) rememberDef(line); } catch (e) {}
    await plotAll();
    S.graph.cur = Math.min(4, k + 1);
    loadGraphEntry();
    refresh();
  }

  function graphKey(k, ctrl, shift) {
    if (trace) {
      const ys = gdata[trace.f];
      if (k === 'left') trace.i = Math.max(0, trace.i - 3);
      else if (k === 'right') trace.i = Math.min(ys.length - 1, trace.i + 3);
      else if (k === 'up' || k === 'down') {
        const fs = gdata.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
        const p = fs.indexOf(trace.f);
        trace.f = fs[(p + (k === 'up' ? -1 : 1) + fs.length) % fs.length];
      } else if (k === 'esc' || k === 'enter') trace = null;
      drawGraph();
      return;
    }
    if (k === 'menu') return graphMenu();
    if (k === 'enter') return graphEnter();
    if (ged.isEmpty()) {
      if (k === 'left' || k === 'right') return pan(k === 'left' ? -1 : 1, 0);
      if (k === 'up' && !ctrl) { if (S.graph.cur > 0) return switchF(-1); return pan(0, 1); }
      if (k === 'down') { if (S.graph.cur < S.graph.fs.length) return switchF(1); return pan(0, -1); }
      if (k === 'add' && !ctrl) return zoom(0.5);
      if (k === 'sub' && !ctrl) return zoom(2);
    } else {
      if (k === 'up' && !ged.up()) { switchF(-1); return; }
      if (k === 'down' && !ged.down()) { switchF(1); return; }
      if (k === 'up' || k === 'down') return renderEntry(ged, $('#gentry'));
    }
    if (editKey(ged, k, ctrl, shift)) renderEntry(ged, $('#gentry'));
  }

  // ================================================================ 키 처리
  const OPS_ANS = new Set(['add', 'sub', 'mul', 'div', 'pow', 'sq']);
  function press(k) {
    if (navigator.vibrate) navigator.vibrate(6);
    const M = S.mods;
    if (k === 'ctrl') { M.ctrl = !M.ctrl; renderStatus(); return; }
    if (k === 'shift') { if (M.shift) { M.caps = !M.caps; M.shift = false; } else M.shift = true; renderStatus(); return; }
    const ctrl = M.ctrl, shift = M.shift || M.caps;
    M.ctrl = false; M.shift = false;
    renderStatus();

    if (k !== 'click') hidePtr();
    if (k === 'ret') k = 'enter';
    if (k === 'scratch') { if (!ctrl) toggleScratch(); return; }
    if (ctrl && (k === 'on' || k === 'add' || k === 'sub' || k === 'dot' || k === 'mul')) return;   // off, 밝기, capture: 해당 없음
    if (k === 'on') { if (S.mode === 'home' && lastMode) setMode(lastMode); else goHome(); return; }
    const o = top();
    if (o) {
      if (o.type === 'menu') menuKey(o, k);
      else if (o.type === 'pal') palKey(o, k);
      else if (o.type === 'list') listKey(o, k, shift);
      else if (o.type === 'dlg') dlgKey(o, k, ctrl, shift);
      else if (o.type === 'alert') alertKey(o, k);
      else if (o.type === 'help') helpKey(o, k);
      refresh();
      return;
    }
    if (S.mode === 'home') { homeKey(k); return; }
    if (k === 'doc') { if (ctrl) openMenu('Insert Page', [['Add Calculator', () => setMode('calc')], ['Add Graphs', () => setMode('graph')]]); else docMenu(); return; }
    if (ctrl && !S.scratch && (k === 'left' || k === 'right')) { setMode(S.mode === 'calc' ? 'graph' : 'calc'); return; }
    if (ctrl && k === 'up' && !S.scratch) { pageSorter(); return; }
    if (S.mode === 'graph') { graphKey(k, ctrl, shift); return; }

    // ---- 계산기
    if (S.sel) {
      if (k === 'up') return moveSel(-1);
      if (k === 'down') return moveSel(1);
      if (k === 'enter' || k === 'click') return pasteSel();
      if (k === 'esc') { S.sel = null; renderHist(); renderEntry(); return; }
      S.sel = null; renderHist();
    }
    if (k === 'menu') { openMenu('menu', calcMenu()); return; }
    if (k === 'enter') { evaluate(ctrl); return; }
    if (k === 'up') { if (!ed.up()) moveSel(-1); else renderEntry(); return; }
    if (k === 'down') { ed.down(); renderEntry(); return; }
    if (k === 'esc' && !ctrl) { if (S.scratch && ed.isEmpty()) closeScratch(); return; }
    if (k === 'click') return;
    if (!ctrl && ed.isEmpty() && OPS_ANS.has(k) && S.hist.some((h) => h.out)) ed.insertText('ans');
    if (editKey(ed, k, ctrl, shift)) renderEntry();
  }

  function refresh() {
    renderOv();
    if (S.mode === 'home') renderHome();
    else if (S.mode === 'calc') renderEntry(); else renderEntry(ged, $('#gentry'));
  }

  function renderStatus() {
    const M = S.mods;
    $('#mCtrl').classList.toggle('on', M.ctrl);
    $('#mShift').classList.toggle('on', M.shift || M.caps);
    $('#mShift').textContent = M.caps ? '⇪' : '⇧';
    $('#angInd').textContent = S.set.deg ? 'DEG' : 'RAD';
    $('#modeInd').textContent = S.set.calc === 'approx' ? 'APPROX' : S.set.calc === 'exact' ? 'EXACT' : '';
    document.querySelectorAll('.k[data-k="ctrl"]').forEach((b) => b.classList.toggle('lit', M.ctrl));
    document.querySelectorAll('.k[data-k="shift"]').forEach((b) => b.classList.toggle('lit', M.shift || M.caps));
  }

  // ================================================================ 키패드 만들기
  // [id, 라벨, ctrl라벨, 클래스]
  const K = (id, label, cl, cls) => ({ id, label, cl: cl || '', cls: cls || '' });
  const KEYS_TOP = {
    esc: K('esc', 'esc', '↶', 'f'), tab: K('tab', 'tab', '', 'f'),
    scratch: K('scratch', '<span class="ico-scr"></span>', 'save', 'f'),
    on: K('on', '<span class="ico-home"></span>on', 'off', 'f'), doc: K('doc', 'doc<small>▾</small>', '+page', 'f'), menu: K('menu', 'menu', '<span class="ico-ctx"></span>', 'f'),
  };
  // 실물 사진 기준 배치. 열: 1,2 = 왼쪽 쌍 / 4,6,8 = 숫자 / 10,11 = 오른쪽 쌍 (3,5,7,9 는 간격)
  // [키, 시작열, 칸수, 쌍(L/R)]
  const MAIN = [
    [[K('ctrl', 'ctrl', '', 'f ctrl'), 1, 2], [K('shift', '⇧shift', 'CAPS', 'f'), 4, 1], [K('var', 'var', 'sto→', 'f'), 8, 1], [K('del', 'del', 'clear', 'f'), 10, 2]],
    [[K('eq', '=', '|≠≥▸', 'f pl'), 1], [K('trig', 'trig<small>▸</small>', '?', 'f pr'), 2], [K('7', '7', '', 'n'), 4], [K('8', '8', '', 'n'), 6], [K('9', '9', '', 'n'), 8],
      [K('tmpl', '<span class="ico-tmpl"></span>', ':=', 'f pl'), 10], [K('cat', '<span class="ico-cat"></span>', '∞β°', 'f pr'), 11]],
    [[K('pow', '^', 'ⁿ√x', 'f pl'), 1], [K('sq', 'x²', '√', 'f pr'), 2], [K('4', '4', '', 'n'), 4], [K('5', '5', '', 'n'), 6], [K('6', '6', '', 'n'), 8],
      [K('mul', '×', '“□”', 'f pl'), 10], [K('div', '÷', '<span class="ico-frac"></span>', 'f pr'), 11]],
    [[K('exp', 'eˣ', 'ln', 'f pl'), 1], [K('tenx', '10ˣ', 'log', 'f pr'), 2], [K('1', '1', '', 'n'), 4], [K('2', '2', '', 'n'), 6], [K('3', '3', '', 'n'), 8],
      [K('add', '+', '◐▸', 'f pl'), 10], [K('sub', '−', '◂◐', 'f pr'), 11]],
    [[K('lp', '(', '[ ]', 'f pl'), 1], [K('rp', ')', '{ }', 'f pr'), 2], [K('0', '0', '', 'n'), 4], [K('dot', '.', 'capture', 'n'), 6], [K('neg', '(−)', 'ans', 'n'), 8],
      [K('enter', 'enter', '≈', 'f enter'), 10, 2]],
  ];
  // 9열. [키, 시작열, 칸수]
  const ALPHA = [
    [[K('ee', 'EE', '', 'f'), 1], ...'abcdefg'.split('').map((c, i) => [K(c, c.toUpperCase(), '', 'a'), i + 2]), [K('qe', '?!▸', '', 'f'), 9]],
    [[K('pi', 'π▸', '', 'f'), 1], ...'hijklmn'.split('').map((c, i) => [K(c, c.toUpperCase(), '', 'a'), i + 2]), [K('flag', '⚑▸', '', 'f'), 9]],
    [[K('comma', ',', '', 'f'), 1], ...'opqrstu'.split('').map((c, i) => [K(c, c.toUpperCase(), '', 'a'), i + 2]), [K('ret', '↵', '', 'f'), 9]],
    [...'vwxyz'.split('').map((c, i) => [K(c, c.toUpperCase(), '', 'a'), i + 2]), [K('space', '⎵', '', 'a'), 7, 2]],
  ];

  function keyEl(k) {
    if (!k) return Object.assign(document.createElement('div'), { className: 'kgap' });
    const w = document.createElement('div');
    w.className = 'kw ' + (k.cls.split(' ').filter((c) => /^w\d$/.test(c)).join(' ')) + (/\bn\b/.test(k.cls) || k.id === 'neg' || k.id === 'dot' ? ' kn' : '');
    const cl = document.createElement('div');
    cl.className = 'cl';
    cl.innerHTML = k.cl;
    const b = document.createElement('button');
    b.className = 'k ' + k.cls;
    b.dataset.k = k.id;
    b.innerHTML = k.label;
    w.append(cl, b);
    bindKey(b, k.id);
    return w;
  }

  const REPEAT = new Set(['del', 'left', 'right', 'up', 'down']);
  function bindKey(el, id) {
    let t1 = null, t2 = null;
    const stop = () => { clearTimeout(t1); clearInterval(t2); el.classList.remove('dn'); };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.classList.add('dn');
      press(id);
      if (REPEAT.has(id)) t1 = setTimeout(() => { t2 = setInterval(() => press(id), 70); }, 420);
    });
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointerleave', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ---------- 화면 포인터 (터치패드 문지르기)
  const ptr = { on: false, x: 160, y: 120, el: null, t: null };
  function showPtr() {
    if (!ptr.el) { ptr.el = document.createElement('div'); ptr.el.id = 'ptr'; $('#scr').appendChild(ptr.el); }
    ptr.on = true; ptr.el.style.display = 'block'; placePtr();
  }
  function hidePtr() { if (ptr.on) { ptr.on = false; ptr.el.style.display = 'none'; } }
  function placePtr() {
    clearTimeout(ptr.t); ptr.t = setTimeout(hidePtr, 8000);
    ptr.el.style.transform = `translate(${ptr.x}px, ${ptr.y}px)`;
  }
  function movePtr(dx, dy) {
    ptr.x = Math.max(0, Math.min(318, ptr.x + dx)); ptr.y = Math.max(0, Math.min(238, ptr.y + dy));
    placePtr();
  }
  function ptrClick() {
    const r = $('#scr').getBoundingClientRect();
    ptr.el.style.display = 'none';
    const el = document.elementFromPoint(r.left + ptr.x * SC + 1, r.top + ptr.y * SC + 1);
    ptr.el.style.display = 'block'; placePtr();
    if (el && $('#scr').contains(el)) {
      if (navigator.vibrate) navigator.vibrate(6);
      el.click();
    }
  }

  function buildKeypad() {
    const T = $('#topkeys');
    const place = (id, area) => { const e = keyEl(KEYS_TOP[id]); e.style.gridArea = area; T.appendChild(e); };
    place('esc', 'esc'); place('scratch', 'scr'); place('tab', 'tab'); place('on', 'on'); place('doc', 'doc'); place('menu', 'menu');
    // 터치패드
    const pad = $('#pad');
    pad.style.gridArea = 'pad';
    T.appendChild(pad);
    // 짧게 누름 = 화살표/클릭, 길게 누름 = 반복, 문지르기 = 화면 포인터 이동
    let t1 = null, t2 = null, dir = null, st = null;
    const stop = () => { clearTimeout(t1); clearInterval(t2); pad.className = 'pad'; };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { pad.setPointerCapture(e.pointerId); } catch (_) {}
      const r = pad.getBoundingClientRect();
      const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
      dir = Math.hypot(dx, dy) < 0.17 ? 'click' : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      st = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, glide: false, fired: false, w: r.width };
      pad.className = 'pad p-' + dir;
      if (dir !== 'click') t1 = setTimeout(() => { if (st && !st.glide) { st.fired = true; press(dir); t2 = setInterval(() => press(dir), 80); } }, 380);
    });
    pad.addEventListener('pointermove', (e) => {
      if (!st || st.fired) return;
      if (!st.glide && Math.hypot(e.clientX - st.x, e.clientY - st.y) > st.w * 0.06) {
        st.glide = true; clearTimeout(t1); pad.className = 'pad glide'; showPtr();
      }
      if (st.glide) {
        const f = 1.6 * 320 / st.w;
        movePtr((e.clientX - st.lx) * f, (e.clientY - st.ly) * f);
      }
      st.lx = e.clientX; st.ly = e.clientY;
    });
    pad.addEventListener('pointerup', () => {
      stop();
      if (st && !st.glide && !st.fired) {
        if (dir === 'click' && ptr.on) ptrClick(); else press(dir);
      }
      st = null;
    });
    pad.addEventListener('pointercancel', () => { stop(); st = null; });

    const Mn = $('#mainkeys');
    MAIN.forEach((row, ri) => row.forEach(([k, c, n]) => {
      const e = keyEl(k); e.style.gridColumn = `${c} / span ${n || 1}`; e.style.gridRow = String(ri + 1);
      if (/\bp[lr]\b/.test(k.cls)) e.classList.add(k.cls.includes('pl') ? 'kpl' : 'kpr');
      Mn.appendChild(e);
    }));
    const A = $('#alphakeys');
    ALPHA.forEach((row, ri) => row.forEach(([k, c, n]) => {
      const e = keyEl(k); e.style.gridColumn = `${c} / span ${n || 1}`; e.style.gridRow = String(ri + 1);
      A.appendChild(e);
    }));
    // 터치패드 둘레의 ctrl 기능 표시
    [['u', '<span class="ico-pages"></span>'], ['l', '<span class="ico-pgl"></span>'], ['r', '<span class="ico-pgr"></span>']].forEach(([c, h]) => {
      const d = document.createElement('div'); d.className = 'pcl ' + c; d.innerHTML = h; pad.appendChild(d);
    });
  }

  // 상태줄 페이지 탭 터치
  document.querySelectorAll('#ptab .pt').forEach((t) => t.addEventListener('click', () => { if (!S.ov.length && !S.scratch) setMode(t.dataset.p); }));

  // Home 화면 터치
  document.querySelectorAll('#homeApp [data-i]').forEach((el) => el.addEventListener('click', () => {
    if (S.ov.length) return;
    homeSel = +el.dataset.i; renderHome(); HOME_ACT[homeSel]();
  }));

  // 컴퓨터 키보드 (확인용)
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey) return;
    const m = { Enter: 'enter', Backspace: 'del', Escape: 'esc', Tab: 'tab', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '^': 'pow', '(': 'lp', ')': 'rp', '=': 'eq', '.': 'dot', ',': 'comma', ' ': 'space' };
    let k = m[e.key];
    if (!k && /^[0-9a-z]$/.test(e.key)) k = e.key;
    if (!k && /^[A-Z]$/.test(e.key)) { S.mods.shift = true; k = e.key.toLowerCase(); }
    if (!k) {
      if (e.key.length === 1 && !S.ov.length && S.mode !== 'home') { e.preventDefault(); (S.mode === 'calc' ? ed : ged).insertText(e.key); refresh(); }
      return;
    }
    e.preventDefault();
    if (e.ctrlKey) S.mods.ctrl = true;
    press(k);
  });

  // ================================================================ 크기 맞추기
  let SC = 1;
  function scale() { return SC; }
  function fit() {
    const dev = $('#device');
    document.documentElement.style.setProperty('--u', '1px');
    document.documentElement.style.setProperty('--kh', '1');
    const hU = dev.offsetHeight;     // u=1px 일 때 높이 = 단위 수
    const hK = $('.keypad').offsetHeight;
    const cs = getComputedStyle(document.body);
    // 실제로 배치된 body 높이를 잰다 (아이폰 홈 화면 앱은 innerHeight 와 CSS 높이가 다를 때가 있음)
    let vh = document.body.getBoundingClientRect().height || window.innerHeight;
    // 아이폰 홈 화면 앱: CSS 높이가 상태줄 높이만큼 짧게 잡히는 문제 → 실제 화면 높이로 늘림
    if (navigator.standalone === true) {
      const portrait = window.innerHeight >= window.innerWidth;
      const full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
      if (full > vh) {
        vh = full;
        document.documentElement.style.height = full + 'px';
        document.body.style.bottom = 'auto';
        document.body.style.height = full + 'px';
      }
    }
    const availH = vh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const W = document.documentElement.clientWidth || window.innerWidth;
    // 폭을 꽉 채우는 것이 우선. 세로가 모자라면 키 높이를 먼저 줄이고(최소 0.78), 그래도 모자랄 때만 전체를 축소
    let u = W / 100;
    let kh = 1 + (availH - hU * u) / (hK * u);
    if (kh < 0.6) { kh = 0.6; u = availH / (hU - 0.4 * hK); }
    kh = Math.min(1.45, kh);
    document.documentElement.style.setProperty('--u', u + 'px');
    document.documentElement.style.setProperty('--kh', String(kh));
    document.documentElement.style.setProperty('--fk', String(Math.min(1, kh + 0.22)));
    const over = dev.offsetHeight - availH;   // 키 사이 간격 등 비선형 부분 보정
    if (over > 0.5) document.documentElement.style.setProperty('--u', (u * availH / dev.offsetHeight) + 'px');
    const scr = $('#scrwrap');
    SC = scr.clientWidth / 320;
    $('#scr').style.transform = `scale(${SC})`;
    if (S.mode === 'graph') drawGraph();
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 300));
  window.addEventListener('pageshow', () => setTimeout(fit, 100));

  // ================================================================ 시작
  buildKeypad();
  fit();
  renderStatus();
  renderHist();
  renderEntry();
  setMode('calc');
  setMode('home');
  engine.start();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fit(); refresh(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
