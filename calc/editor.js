/* 2D 수식 입력기 (템플릿 칸 이동 방식)
 * 트리: Row = { items: [문자열 | 노드], parent: {node, k} | null }
 *       노드 = { t: 종류, s: [Row...], r?, c? }
 */
'use strict';
(function (global) {
  const GREEK = { 'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\varepsilon', 'ζ': '\\zeta',
    'η': '\\eta', 'θ': '\\theta', 'ι': '\\iota', 'κ': '\\kappa', 'λ': '\\lambda', 'μ': '\\mu', 'ν': '\\nu', 'ξ': '\\xi',
    'ρ': '\\rho', 'σ': '\\sigma', 'τ': '\\tau', 'υ': '\\upsilon', 'φ': '\\varphi', 'χ': '\\chi', 'ψ': '\\psi', 'ω': '\\omega',
    'Γ': '\\Gamma', 'Δ': '\\Delta', 'Θ': '\\Theta', 'Λ': '\\Lambda', 'Σ': '\\Sigma', 'Φ': '\\Phi', 'Ψ': '\\Psi', 'Ω': '\\Omega' };
  const CHAR_TEX = { '*': '\\cdot ', '×': '\\cdot ', '÷': '\\div ', '-': '-', '−': '-', 'π': '\\pi ', 'ℯ': '\\mathrm{e}', 'ⅈ': '\\mathrm{i}',
    '∞': '\\infty ', '°': '^{\\circ}', '→': '\\rightarrow ', '▸': '\\blacktriangleright ', '≠': '\\ne ', '≤': '\\le ', '≥': '\\ge ',
    '|': '\\mid ', '{': '\\{', '}': '\\}', '_': '\\_', ' ': '\\ ', '#': '\\#', '%': '\\%', '&': '\\&', '$': '\\$', '\\': '\\backslash ',
    '~': '\\sim ', 'ᵀ': '^{\\mathsf{T}}', 'ᴇ': '\\mathsf{E}', '<': '<', '>': '>', ',': ',\\,', '^': '\\hat{}', ':': ':', '"': '"' };
  const CHAR_TXT = { '×': '*', '÷': '/', '−': '-', 'ᴇ': '*10^' };

  const CARET = '\\htmlClass{cur}{\\vphantom{X}}';

  // 종류별 정의: n=칸 수, tex, txt, 위/아래 이동
  const T = {
    frac: { n: 2, tex: (a) => `\\frac{${a[0]}}{${a[1]}}`, txt: (a) => `((${a[0]})/(${a[1]}))`, up: { 1: 0 }, down: { 0: 1 } },
    pow: { n: 1, tex: (a) => `^{${a[0]}}`, txt: (a) => `^(${a[0]})` },
    sqrt: { n: 1, tex: (a) => `\\sqrt{${a[0]}}`, txt: (a) => `sqrt(${a[0]})` },
    root: { n: 2, tex: (a) => `\\sqrt[${a[0]}]{${a[1]}}`, txt: (a) => `root(${a[1]},${a[0]})` },
    logb: { n: 2, tex: (a) => `\\log_{${a[0]}}\\!\\left(${a[1]}\\right)`, txt: (a) => `log(${a[1]},${a[0]})`, down: { 1: 0 } },
    abs: { n: 1, tex: (a) => `\\left|${a[0]}\\right|`, txt: (a) => `abs(${a[0]})` },
    dd: { n: 2, tex: (a) => `\\frac{d}{d${a[0]}}\\left(${a[1]}\\right)`, txt: (a) => `diff((${a[1]}),${a[0]})` },
    ddn: { n: 3, tex: (a) => `\\frac{d^{${a[0]}}}{d${a[1]}^{${a[0]}}}\\left(${a[2]}\\right)`, txt: (a) => `diff((${a[2]}),${a[1]},${a[0]})` },
    intd: { n: 4, tex: (a) => `\\int_{${a[0]}}^{${a[1]}}${a[2]}\\,d${a[3]}`, txt: (a) => `int((${a[2]}),${a[3]},${a[0]},${a[1]})`, up: { 0: 1 }, down: { 1: 0 } },
    inti: { n: 2, tex: (a) => `\\int ${a[0]}\\,d${a[1]}`, txt: (a) => `int((${a[0]}),${a[1]})` },
    sum: { n: 4, tex: (a) => `\\sum_{${a[0]}=${a[1]}}^{${a[2]}}${a[3]}`, txt: (a) => `sum((${a[3]}),${a[0]},${a[1]},${a[2]})`, up: { 0: 2, 1: 2 }, down: { 2: 1 } },
    prod: { n: 4, tex: (a) => `\\prod_{${a[0]}=${a[1]}}^{${a[2]}}${a[3]}`, txt: (a) => `product((${a[3]}),${a[0]},${a[1]},${a[2]})`, up: { 0: 2, 1: 2 }, down: { 2: 1 } },
    lim: { n: 3, tex: (a) => `\\lim_{${a[0]}\\to ${a[1]}}${a[2]}`, txt: (a) => `limit((${a[2]}),${a[0]},${a[1]})` },
    mat: {
      tex: (a, nd) => {
        const rows = [];
        for (let i = 0; i < nd.r; i++) rows.push(a.slice(i * nd.c, i * nd.c + nd.c).join(' & '));
        return `\\begin{bmatrix}${rows.join('\\\\')}\\end{bmatrix}`;
      },
      txt: (a, nd) => {
        const rows = [];
        for (let i = 0; i < nd.r; i++) rows.push('[' + a.slice(i * nd.c, i * nd.c + nd.c).join(',') + ']');
        return '[' + rows.join(',') + ']';
      },
    },
    sys: { tex: (a) => `\\begin{cases}${a.join('\\\\')}\\end{cases}`, txt: (a) => `{${a.join(',')}}` },
  };

  function Row(items, parent) { this.items = items || []; this.parent = parent || null; }

  function makeNode(t, opts) {
    opts = opts || {};
    const nd = { t };
    let n = T[t].n;
    if (t === 'mat') { nd.r = opts.r || 2; nd.c = opts.c || 2; n = nd.r * nd.c; }
    if (t === 'sys') { nd.r = opts.r || 2; n = nd.r; }
    nd.s = [];
    for (let k = 0; k < n; k++) {
      const row = new Row([], { node: nd, k });
      const init = opts.fill && opts.fill[k];
      if (init) for (const ch of Array.from(init)) row.items.push(ch);
      nd.s.push(row);
    }
    return nd;
  }

  function texEsc(ch) {
    if (CHAR_TEX[ch] != null) return CHAR_TEX[ch];
    if (GREEK[ch]) return GREEK[ch] + ' ';
    if (/[A-Za-z0-9.()[\]+=!?'/;@]/.test(ch)) return ch;
    return '\\text{' + ch.replace(/[{}\\]/g, '') + '}';
  }

  class Editor {
    constructor() { this.clear(); this.undoStack = []; }

    clear() { this.root = new Row(); this.cur = { row: this.root, i: 0 }; }
    isEmpty() { return this.root.items.length === 0; }

    snapshot() { this.undoStack.push(JSON.stringify(this.toJSON())); if (this.undoStack.length > 50) this.undoStack.shift(); }
    undo() { const s = this.undoStack.pop(); if (s) this.fromJSON(JSON.parse(s)); }

    // ---------- 입력
    insertText(str) {
      this.snapshot();
      for (const ch of Array.from(str)) {
        this.cur.row.items.splice(this.cur.i, 0, ch);
        this.cur.i++;
      }
    }

    insertNode(t, opts) {
      this.snapshot();
      opts = opts || {};
      const nd = makeNode(t, opts);
      nd.parentRow = this.cur.row;
      this.cur.row.items.splice(this.cur.i, 0, nd);
      if (opts.after) { this.cur.i++; return nd; }
      const k = opts.slot != null ? opts.slot : nd.s.findIndex((r) => r.items.length === 0);
      const row = nd.s[k < 0 ? 0 : k];
      this.cur = { row, i: row.items.length };
      return nd;
    }

    // 텍스트(예: 이전 결과)를 트리로: ^(…) 와 ^x 는 지수 칸으로
    insertLinear(str) {
      this.snapshot();
      const chars = Array.from(str.replace(/\*\*/g, '^'));
      const push = (ch) => { this.cur.row.items.splice(this.cur.i, 0, ch); this.cur.i++; };
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        if (ch === '^') {
          const nd = makeNode('pow');
          nd.parentRow = this.cur.row;
          this.cur.row.items.splice(this.cur.i, 0, nd);
          this.cur.i++;
          let body = '';
          if (chars[i + 1] === '(') {
            let d = 0, j = i + 1;
            for (; j < chars.length; j++) { if (chars[j] === '(') d++; else if (chars[j] === ')') { d--; if (d === 0) break; } }
            body = chars.slice(i + 2, j).join('');
            i = j;
          } else {
            let j = i + 1;
            if (chars[j] === '-') j++;
            while (j < chars.length && /[\w.ℯπ]/.test(chars[j])) j++;
            body = chars.slice(i + 1, j).join('');
            i = j - 1;
          }
          const save = this.cur;
          this.cur = { row: nd.s[0], i: 0 };
          const stack = this.undoStack.length;
          this.insertLinear(body);
          this.undoStack.length = stack;
          this.cur = save;
        } else if (ch === '*') {
          push('×');
        } else push(ch);
      }
    }

    // ---------- 이동
    _parentPos(row) {
      const p = row.parent; // {node, k}
      const pr = p.node.parentRow;
      return { node: p.node, k: p.k, prow: pr, pi: pr.items.indexOf(p.node) };
    }

    right() {
      const { row, i } = this.cur;
      if (i < row.items.length) {
        const it = row.items[i];
        if (typeof it === 'string') { this.cur.i++; return true; }
        this.cur = { row: it.s[0], i: 0 };
        return true;
      }
      if (!row.parent) return false;
      const P = this._parentPos(row);
      if (P.k + 1 < P.node.s.length) this.cur = { row: P.node.s[P.k + 1], i: 0 };
      else this.cur = { row: P.prow, i: P.pi + 1 };
      return true;
    }

    left() {
      const { row, i } = this.cur;
      if (i > 0) {
        const it = row.items[i - 1];
        if (typeof it === 'string') { this.cur.i--; return true; }
        const last = it.s[it.s.length - 1];
        this.cur = { row: last, i: last.items.length };
        return true;
      }
      if (!row.parent) return false;
      const P = this._parentPos(row);
      if (P.k > 0) { const r = P.node.s[P.k - 1]; this.cur = { row: r, i: r.items.length }; }
      else this.cur = { row: P.prow, i: P.pi };
      return true;
    }

    _vert(dir) {
      let row = this.cur.row;
      while (row.parent) {
        const P = this._parentPos(row);
        const nd = P.node;
        let to = null;
        if (nd.t === 'mat') {
          const r = Math.floor(P.k / nd.c) + dir, c = P.k % nd.c;
          if (r >= 0 && r < nd.r) to = r * nd.c + c;
        } else if (nd.t === 'sys') {
          const r = P.k + dir;
          if (r >= 0 && r < nd.r) to = r;
        } else {
          const map = T[nd.t][dir < 0 ? 'up' : 'down'];
          if (map && map[P.k] != null) to = map[P.k];
        }
        if (to != null) {
          const r = nd.s[to];
          this.cur = { row: r, i: Math.min(this.cur.row === row ? this.cur.i : r.items.length, r.items.length) };
          return true;
        }
        row = P.prow;
      }
      return false;
    }
    up() { return this._vert(-1); }
    down() { return this._vert(1); }

    // 다음 빈 칸(또는 다음 칸)으로
    tab() {
      const slots = [];
      const walk = (row) => {
        for (const it of row.items) if (typeof it !== 'string') for (const r of it.s) { slots.push(r); walk(r); }
      };
      walk(this.root);
      if (!slots.length) return;
      const L = slots.length;
      const idx = slots.indexOf(this.cur.row);
      for (let n = 1; n <= L; n++) {
        const r = slots[(idx + n + L) % L];
        if (r.items.length === 0) { this.cur = { row: r, i: 0 }; return; }
      }
      const r = slots[(idx + 1 + L) % L];
      this.cur = { row: r, i: r.items.length };
    }

    home() { this.cur = { row: this.root, i: 0 }; }
    end() { this.cur = { row: this.root, i: this.root.items.length }; }

    // ---------- 지우기
    backspace() {
      this.snapshot();
      const { row, i } = this.cur;
      const empty = (nd) => nd.s.every((r) => r.items.length === 0);
      if (i > 0) {
        const it = row.items[i - 1];
        if (typeof it === 'string' || empty(it)) { row.items.splice(i - 1, 1); this.cur.i--; return; }
        const last = it.s[it.s.length - 1];
        this.cur = { row: last, i: last.items.length };
        this.undoStack.pop();
        return;
      }
      if (!row.parent) { this.undoStack.pop(); return; }
      const P = this._parentPos(row);
      if (empty(P.node)) {
        P.prow.items.splice(P.pi, 1);
        this.cur = { row: P.prow, i: P.pi };
      } else if (P.node.t === 'pow' || P.node.s.length === 1) {
        // 틀 풀기: 내용만 남김
        P.prow.items.splice(P.pi, 1, ...P.node.s[0].items.map((x) => { if (typeof x !== 'string') x.parentRow = P.prow; return x; }));
        this.cur = { row: P.prow, i: P.pi };
      } else if (P.k > 0) {
        const r = P.node.s[P.k - 1];
        this.cur = { row: r, i: r.items.length };
      } else {
        this.cur = { row: P.prow, i: P.pi };
      }
    }

    // ---------- 출력
    toLatex(withCaret) {
      const self = this;
      function row(r) {
        const caretHere = withCaret && self.cur.row === r;
        if (r.items.length === 0) {
          if (r === self.root) return caretHere ? CARET : '';
          return caretHere ? '\\htmlClass{ph on}{\\square}' : '\\htmlClass{ph}{\\square}';
        }
        const parts = [];
        r.items.forEach((it, idx) => {
          if (caretHere && self.cur.i === idx) parts.push(CARET);
          if (typeof it === 'string') parts.push('{' + texEsc(it) + '}');
          else if (it.t === 'pow') {
            const sup = T.pow.tex(it.s.map(row));
            if (parts.length && parts[parts.length - 1] !== CARET) parts[parts.length - 1] = '{' + parts[parts.length - 1] + '}' + sup;
            else parts.push('{}' + sup);
          } else parts.push('{' + T[it.t].tex(it.s.map(row), it) + '}');
        });
        if (caretHere && self.cur.i === r.items.length) parts.push(CARET);
        return parts.join('');
      }
      return row(this.root);
    }

    toText() {
      function row(r) {
        let out = '';
        for (const it of r.items) {
          if (typeof it === 'string') out += CHAR_TXT[it] != null ? CHAR_TXT[it] : it;
          else out += T[it.t].txt(it.s.map(row), it);
        }
        return out;
      }
      let s = row(this.root);
      s = s.replace(/(sin|cos|tan|csc|sec|cot)(h?)⁻¹\(/g, 'a$1$2(');
      // 닫는 괄호 자동 보충 (Nspire 처럼)
      let d = 0;
      for (const ch of s) { if (ch === '(') d++; else if (ch === ')') d = Math.max(0, d - 1); }
      return s + ')'.repeat(d);
    }

    // 닫히지 않은 괄호를 끝에 보충 (기록 표시용)
    closeParens() {
      let d = 0;
      const walk = (r) => { for (const it of r.items) { if (it === '(') d++; else if (it === ')') d--; else if (typeof it !== 'string') it.s.forEach(walk); } };
      walk(this.root);
      for (; d > 0; d--) this.root.items.push(')');
    }

    // ---------- 저장/복원
    toJSON() {
      const row = (r) => r.items.map((it) => (typeof it === 'string' ? it : { t: it.t, r: it.r, c: it.c, s: it.s.map(row) }));
      return row(this.root);
    }

    fromJSON(data) {
      const build = (arr, parent) => {
        const r = new Row([], parent);
        for (const it of arr) {
          if (typeof it === 'string') r.items.push(it);
          else {
            const nd = { t: it.t, r: it.r, c: it.c, s: [] };
            nd.parentRow = r;
            it.s.forEach((sub, k) => nd.s.push(build(sub, { node: nd, k })));
            r.items.push(nd);
          }
        }
        return r;
      };
      this.root = build(data || [], null);
      this.cur = { row: this.root, i: this.root.items.length };
    }

    // 다른 트리를 현재 위치에 붙여넣기
    insertJSON(data) {
      this.snapshot();
      const tmp = new Editor();
      tmp.fromJSON(data);
      for (const it of tmp.root.items) {
        if (typeof it !== 'string') it.parentRow = this.cur.row;
        this.cur.row.items.splice(this.cur.i, 0, it);
        this.cur.i++;
      }
    }

    static latexOf(json) { const e = new Editor(); e.fromJSON(json); return e.toLatex(false); }
    static textOf(json) { const e = new Editor(); e.fromJSON(json); return e.toText(); }
  }

  global.MathEditor = Editor;
})(window);
