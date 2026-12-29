'use strict';
/* 낙서풍 그리기 도구. 좌표는 400x700 기준이고, 긴 화면에서는 위아래로 Y0~Y1까지 더 그린다. */
const W = 400;
let Y0 = 0, Y1 = 700;
const INK = '#1f2c82', PAPER = '#f3f5f1', HL = '#ffe245', PINK = '#ff7d9c', RED = '#e8322e',
  BLACK = '#14110f', SKIN = '#fff4e8', SKY = '#c9e4ff', GRAY = '#d5dae6', GREEN = '#8fd08a', WOOD = '#e9bd84';
let ctx = null, boil = 0, seq = 0;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

function J(a) {
  const s = Math.sin(++seq * 127.1 + boil * 311.7) * 43758.5453;
  return (s - Math.floor(s) - .5) * 2 * a;
}
function stroke(o) {
  if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
  if (o.w !== 0) {
    ctx.strokeStyle = o.c || INK; ctx.lineWidth = o.w || 3;
    ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke();
  }
}
function curve(p, o = {}) {
  const j = o.j ?? 1, q = p.map(a => [a[0] + J(j), a[1] + J(j)]), n = q.length;
  ctx.beginPath();
  if (o.close) {
    ctx.moveTo((q[n - 1][0] + q[0][0]) / 2, (q[n - 1][1] + q[0][1]) / 2);
    for (let i = 0; i < n; i++) {
      const b = q[(i + 1) % n];
      ctx.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + b[0]) / 2, (q[i][1] + b[1]) / 2);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(q[i][0], q[i][1], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
    ctx.lineTo(q[n - 1][0], q[n - 1][1]);
  }
  stroke(o);
}
function poly(p, o = {}) {
  const j = o.j ?? 1.2;
  ctx.beginPath();
  p.forEach((a, i) => ctx[i ? 'lineTo' : 'moveTo'](a[0] + J(j), a[1] + J(j)));
  if (o.close) ctx.closePath();
  stroke(o);
}
const line = (x1, y1, x2, y2, o) => poly([[x1, y1], [x2, y2]], o);
const rect = (x, y, w, h, o = {}) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { ...o, close: true });
function circ(x, y, rx, ry = rx, o = {}) {
  const p = [], n = 9, k = 1.065;
  for (let i = 0; i < n; i++) p.push([x + Math.cos(i / n * TAU) * rx * k, y + Math.sin(i / n * TAU) * ry * k]);
  curve(p, { ...o, close: true, j: o.j ?? Math.min(1.2, rx * .06) });
}
function txt(s, x, y, size, o = {}) {
  ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot);
  ctx.font = `${o.big ? 400 : 700} ${size}px ${o.big ? 'BHS' : 'Gaegu'}, sans-serif`;
  ctx.textAlign = o.al || 'center'; ctx.textBaseline = 'middle';
  if (o.out) { ctx.lineWidth = o.outw || size * .28; ctx.strokeStyle = o.out; ctx.lineJoin = 'round'; ctx.strokeText(s, 0, 0); }
  ctx.fillStyle = o.c || INK; ctx.fillText(s, 0, 0); ctx.restore();
}
function wrap(s, size, max) {
  ctx.font = `700 ${size}px Gaegu, sans-serif`;
  const out = []; let l = '';
  for (const w of s.split(' ')) {
    if (l && ctx.measureText(l + ' ' + w).width > max) { out.push(l); l = w; } else l = l ? l + ' ' + w : w;
  }
  out.push(l); return out;
}
/* 말풍선: 꼬리는 (tx,ty)를 향한다 */
function bubble(s, x, y, max, tx, ty, o = {}) {
  const size = o.size || 22, ls = wrap(s, size, max), h = ls.length * size * 1.1 + 22;
  let w = 0; ls.forEach(l => w = Math.max(w, ctx.measureText(l).width)); w += 32;
  const L = x - w / 2, T = y - h / 2, f = o.fill || '#fff', up = ty < y, ey = up ? T : T + h;
  const bx = clamp(tx, L + 22, L + w - 22);
  poly([[L, T], [L + w, T], [L + w, T + h], [L, T + h]], { fill: f, close: true });
  poly([[bx - 9, ey + (up ? 2 : -2)], [tx, ty], [bx + 9, ey + (up ? 2 : -2)]], { fill: f });
  line(bx - 8, ey, bx + 8, ey, { c: f, w: 4, j: 0 });
  ls.forEach((l, i) => txt(l, x, T + 11 + size * .56 + i * size * 1.1, size, { c: o.c }));
}
function bar(x, y, w, v, label, col) {
  rect(x, y, w, 20, { fill: '#fff' });
  const k = clamp(v / 100, 0, 1);
  if (k > .01) { ctx.fillStyle = col; ctx.fillRect(x + 3, y + 3, (w - 6) * k, 14); }
  txt(label, x + 2, y - 12, 19, { al: 'left' });
}

/* ───────── 얼굴 ───────── */
function face(m, look = 0) {
  const e = (x, r = 3.6) => circ(x + look * 5, -2, r, r, { fill: INK, w: 1, j: .3 });
  if (m === 'panic' || m === 'shock') {
    for (const x of [-14, 14]) { circ(x, -4, 9.5, 11, { fill: '#fff', w: 2.4 }); circ(x + look * 4, -3, 2.2, 2.2, { fill: INK, w: 1, j: .3 }); }
    if (m === 'shock') circ(0, 20, 7, 10, { fill: INK });
    else curve([[-13, 19], [-7, 14], [-1, 20], [5, 14], [13, 19]]);
    curve([[33, -22], [28, -10], [34, -7], [38, -11], [33, -22]], { fill: SKY, w: 2 });
  } else if (m === 'hold') {
    poly([[-21, -9], [-10, -3], [-21, 3]]); poly([[21, -9], [10, -3], [21, 3]]);
    circ(-24, 12, 9, 7, { fill: PINK, w: 0 }); circ(24, 12, 9, 7, { fill: PINK, w: 0 });
    curve([[-6, 17], [-2, 14], [2, 18], [6, 15]]);
  } else if (m === 'sleep') {
    curve([[-21, -3], [-14, 1], [-7, -3]]); curve([[7, -3], [14, 1], [21, -3]]);
    circ(1, 17, 4, 5); curve([[4, 21], [6, 30], [4, 34]], { c: '#69a9ea', w: 2.5 });
  } else if (m === 'smile') {
    curve([[-21, 0], [-14, -8], [-7, 0]]); curve([[7, 0], [14, -8], [21, 0]]);
    curve([[-13, 11], [0, 27], [13, 11], [-13, 11]], { fill: '#fff' });
  } else if (m === 'angry') {
    e(-13); e(13); line(-24, -15, -7, -8, { w: 4 }); line(24, -15, 7, -8, { w: 4 });
    curve([[-10, 20], [0, 12], [10, 20]]);
  } else if (m === 'cry') {
    for (const s of [-1, 1]) { line(s * 7, -3, s * 21, -3); line(s * 14, 0, s * 14, 26, { c: '#69a9ea', w: 6 }); }
    curve([[-9, 21], [0, 13], [9, 21]]);
  } else if (m === 'smug') {
    line(-21, -5, -7, -5); line(7, -5, 21, -5); e(-11, 3); e(17, 3); curve([[-8, 14], [4, 17], [13, 9]]);
  } else { e(-13); e(13); line(-8, 16, 8, 16); }
}
const SUIT = { me: '#fff', chair: '#aab6e6', park: '#d8cfb4', choi: '#ffd3dd', lee: '#d2ecc9', sec: GRAY, gran: '#ffcf9f' };

/* 사람 한 명. 머리 중심이 (x,y), 머리 반지름 약 40 */
function person(type, x, y, s = 1, m = 'flat', o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); if (o.rot) ctx.rotate(o.rot);
  const len = o.len ?? 300;
  if (len) {
    poly([[-18, 32], [-46, 52], [-56, 84], [-58, len], [58, len], [56, 84], [46, 52], [18, 32]], { fill: SUIT[type], close: true });
    if (type === 'me') {
      poly([[-14, 42], [0, 84], [14, 42]], { c: RED, w: 3 }); rect(-13, 84, 26, 32, { fill: '#fff' }); circ(0, 95, 5, 5, { w: 2 }); line(-7, 108, 7, 108, { w: 2 });
    } else if (type !== 'gran') {
      poly([[-14, 38], [0, 56], [14, 38]], { fill: '#fff' });
      if (type !== 'lee' && type !== 'sec') poly([[0, 54], [-7, 62], [0, 112], [7, 62]], { fill: type === 'chair' ? RED : INK, close: true });
    }
  }
  if (o.headRot) ctx.rotate(o.headRot);
  if (type === 'park') {
    rect(-36, -38, 72, 76, { fill: SKIN });
    for (let i = 0; i < 6; i++) curve([[-36 + i * 3, -36], [-10 + i * 6, -50 + i * 2], [34, -38 + i]], { w: 2.4 });
  } else if (type === 'choi') {
    for (let i = 0; i < 9; i++) { const a = Math.PI + i / 8 * Math.PI; circ(Math.cos(a) * 33, -12 + Math.sin(a) * 38, 13, 13, { fill: '#8e9ad8' }); }
    circ(0, 0, 31, 42, { fill: SKIN });
  } else if (type === 'lee') {
    curve([[-44, 40], [-48, -20], [-28, -50], [0, -54], [28, -50], [48, -20], [44, 40], [30, 46], [0, 40], [-30, 46]], { fill: '#8e9ad8', close: true });
    circ(0, 2, 36, 37, { fill: SKIN }); poly([[-31, -13], [-20, -25], [-8, -14], [4, -25], [16, -14], [31, -17], [22, -36], [-20, -38]], { fill: '#8e9ad8', close: true });
  } else if (type === 'sec') {
    circ(0, -50, 17, 15, { fill: '#8e9ad8' }); circ(0, -6, 41, 41, { fill: '#8e9ad8' }); circ(0, 3, 35, 37, { fill: SKIN });
  } else if (type === 'gran') {
    circ(0, 0, 36, 37, { fill: SKIN });
    for (let i = 0; i < 11; i++) { const a = Math.PI * .92 + i / 10 * Math.PI * 1.16; circ(Math.cos(a) * 34, -8 + Math.sin(a) * 34, 12, 12, { fill: '#d9b8f0' }); }
    for (let i = 0; i < 4; i++) circ(-21 + i * 14, -27, 10, 9, { fill: '#d9b8f0' });
  } else if (type === 'chair') {
    circ(0, 0, 42, 41, { fill: SKIN });
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) curve([[d * 40, -8 + i * 8], [d * 50, -10 + i * 9], [d * 55, -4 + i * 9]], { w: 3 });
    if (!o.wig) {
      for (let i = 0; i < 3; i++) curve([[-6 + i * 6, -42], [-9 + i * 8, -53], [-5 + i * 9, -60]], { w: 1.8 });
      curve([[-27, -22], [-20, -31], [-10, -35]], { c: '#fff', w: 6 });
    }
  } else {
    circ(0, 0, 37, 38, { fill: SKIN });
    poly([[-36, -10], [-33, -28], [-39, -36], [-22, -36], [-20, -50], [-6, -41], [5, -54], [12, -41], [29, -45], [28, -32], [39, -26], [36, -9], [24, -22], [10, -17], [-2, -24], [-15, -16], [-26, -21]], { fill: '#8e9ad8', close: true });
  }
  face(m, o.look || 0);
  if (type === 'park' || type === 'sec') { rect(-26, -13, 22, 18, { w: 2.6 }); rect(4, -13, 22, 18, { w: 2.6 }); line(-4, -5, 4, -5); }
  if (type === 'chair') {
    curve([[-22, 12], [-10, 5], [0, 10], [10, 5], [22, 12]], { w: 6 });
    line(-23, -17, -8, -15, { w: 5 }); line(23, -17, 8, -15, { w: 5 });
    if (o.wig) wig(0, -33, .84, o.wigOpt || {});
  }
  ctx.restore();
}

/* 이 게임에서 진짜 검은 것은 가발과 그 머리카락, 검은 고양이뿐이다 */
function wig(x, y, s = 1, o = {}) {
  ctx.save(); ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); ctx.scale(s * (o.sx || 1), s * (o.sy || 1));
  if (o.legs != null) for (const d of [-1, 1]) {
    const k = Math.sin(o.legs * 14) * 7 * d;
    poly([[d * 18, 18], [d * 20 + k, 40], [d * 28 + k, 42]], { c: BLACK, w: 5 });
  }
  if (o.arms != null) for (const d of [-1, 1]) poly([[d * 44, 4], [d * 62, -6 + Math.sin(o.arms * 9) * 9], [d * 70, -20 + Math.sin(o.arms * 9) * 14]], { c: BLACK, w: 5 });
  curve([[-52, 25], [-58, 2], [-46, -24], [-18, -38], [14, -39], [43, -27], [58, 0], [53, 26], [46, 29], [40, 6], [24, 14], [6, 4], [-10, 15], [-28, 6], [-41, 28]], { fill: BLACK, c: BLACK, close: true, w: 4, j: 1.6 });
  for (const p of [[[-52, 22], [-60, 32], [-65, 30]], [[50, 22], [60, 33], [66, 30]], [[-6, -36], [-3, -50], [8, -52]], [[8, -36], [14, -46], [22, -46]]]) curve(p, { c: BLACK, w: 3 });
  curve([[-34, -14], [-22, -25], [-6, -28]], { c: '#fff', w: 4 }); curve([[-20, -37], [-14, -20], [-18, -8]], { c: '#6a625c', w: 2 });
  if (o.eyes) for (const d of [-1, 1]) {
    if (o.eyes === 'happy') curve([[d * 15 - 8, -2], [d * 15, -11], [d * 15 + 8, -2]], { c: '#fff', w: 4 });
    else {
      circ(d * 15, -5, 9, o.eyes === 'mad' ? 7 : 10, { fill: '#fff', c: BLACK, w: 1 });
      circ(d * 15 + (o.look || 0) * 4, -4, 4, 4, { fill: BLACK, c: BLACK, w: 1, j: .3 });
      if (o.eyes === 'mad') line(d * 26, -17, d * 5, -9, { c: BLACK, w: 6 });
    }
  }
  ctx.restore();
}
function strand(x, y, t) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 5) * .22);
  ctx.globalAlpha = .55 + Math.sin(t * 4) * .3; circ(0, 0, 19, 19, { fill: HL, w: 0 }); ctx.globalAlpha = 1;
  curve([[-5, 15], [8, 6], [-9, -1], [7, -8], [1, -17], [9, -20]], { c: BLACK, w: 3 });
  ctx.restore();
}
function cat(x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  curve([[-44, 40], [-46, 0], [-42, -44], [-20, -30], [20, -30], [42, -44], [46, 0], [44, 40]], { fill: BLACK, c: BLACK, close: true, j: 1.4 });
  for (const d of [-1, 1]) {
    circ(d * 17, -4, 8, 9, { fill: HL, w: 0 }); line(d * 17, -10, d * 17, 3, { c: BLACK });
    line(d * 26, 13, d * 50, 9, { w: 2, c: INK }); line(d * 26, 17, d * 50, 19, { w: 2, c: INK });
  }
  poly([[-4, 8], [4, 8], [0, 13]], { fill: PINK, close: true, w: 1 });
  ctx.restore();
}
function pigeon(x, y, t, d = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(d, 1);
  circ(0, 0, 25, 16, { fill: GRAY }); circ(25, -16, 11, 11, { fill: '#aeb9d8' });
  poly([[35, -17], [47, -12], [34, -10]], { fill: HL, close: true }); circ(28, -18, 2, 2, { fill: RED, w: 1 });
  const f = Math.sin(t * 16) * 26; poly([[-12, -6], [-6, -14 - f], [10, -4]], { fill: '#fff', close: true });
  poly([[-22, 0], [-42, -4], [-40, 8]], { fill: GRAY, close: true });
  ctx.restore();
}
/* 변장 도구 */
function disguise(k, x, y, s = 1, me = true) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const f = (fy, fs, mood = 'flat') => { if (me) person('me', 0, fy, fs, mood, { len: 0 }); };
  if (k === 'pot') {
    for (const [a, b] of [[-62, -40], [-48, -78], [0, -96], [48, -78], [62, -40]]) curve([[0, 20], [a * .4, b * .8], [a, b], [a * .7, b * .4], [0, 24]], { fill: GREEN });
    f(-26, .72); poly([[-36, 18], [36, 18], [26, 70], [-26, 70]], { fill: '#f0906a', close: true });
  } else if (k === 'hanger') {
    line(0, -88, 0, 66, { w: 6 }); poly([[-28, 72], [0, 60], [28, 72]], { w: 5 });
    for (const d of [-1, 1]) curve([[0, -62], [d * 34, -66], [d * 46, -90]], { w: 5 });
    poly([[-46, -58], [-30, -68], [-24, 18], [-52, 18]], { fill: '#d8cfb4', close: true }); f(-26, .68);
    if (me) poly([[-28, -52], [0, -66], [28, -52]], { fill: RED, close: true });
  } else if (k === 'water') {
    rect(-34, -20, 68, 92, { fill: '#fff' }); curve([[-26, -20], [-34, -60], [-20, -92], [20, -92], [34, -60], [26, -20]], { fill: SKY });
    f(-46, .6, 'hold'); rect(-20, 4, 12, 12, { fill: RED }); rect(8, 4, 12, 12, { fill: '#5b8ff5' }); line(-24, 34, 24, 34);
  } else if (k === 'photo') {
    rect(-54, -88, 108, 140, { fill: WOOD }); rect(-42, -76, 84, 116, { fill: SKY }); f(-20, .8, 'smug');
    if (!me) circ(0, -20, 26, 28, { fill: SKIN }); txt('초대 회장', 0, 66, 21);
  } else if (k === 'deer') {
    circ(0, -14, 52, 60, { fill: WOOD });
    for (const d of [-1, 1]) { curve([[d * 16, -40], [d * 34, -66], [d * 32, -98]], { w: 6 }); line(d * 31, -70, d * 56, -90, { w: 5 }); }
    f(-10, .82, 'shock'); if (!me) curve([[-20, -30], [20, -30], [13, 26], [0, 36], [-13, 26]], { fill: '#c98f58', close: true });
  } else if (k === 'catp') {
    if (!me) { cat(0, -10, .9); } else {
      f(-24, .85, 'smile'); for (const d of [-1, 1]) poly([[d * 10, -66], [d * 28, -90], [d * 34, -54]], { fill: BLACK, c: BLACK, close: true });
    }
    circ(0, 42, 40, 28, { fill: '#fff' }); circ(-46, 14, 14, 16, { fill: '#fff' }); txt('福', 0, 42, 26, { c: RED });
  }
  ctx.restore();
}

/* ───────── 배경 ───────── */
function fillAll(c) { ctx.fillStyle = c; ctx.fillRect(-5, Y0 - 5, W + 10, Y1 - Y0 + 10); }
function floor(y, c) { ctx.fillStyle = c; ctx.fillRect(-5, y, W + 10, Y1 - y + 5); line(-10, y, W + 10, y); }
const BG = {
  bed(t) {
    fillAll('#dfe7fb'); rect(240, 90, 110, 130, { fill: '#fff6c9' }); line(295, 90, 295, 220); line(240, 155, 350, 155);
    floor(430, '#c4cdee'); rect(40, 360, 320, 150, { fill: '#fff' }); rect(20, 280, 26, 240, { fill: WOOD });
  },
  subway(t) {
    fillAll('#e4efe6'); const o = (t * 160) % 260;
    for (const x of [18, 214]) {
      ctx.save(); rect(x, 112, 168, 100, { fill: SKY }); ctx.beginPath(); ctx.rect(x + 3, 115, 162, 94); ctx.clip();
      for (let i = -1; i < 3; i++) rect(x + i * 90 + o % 90, 150 - (i & 1) * 20, 55, 90, { fill: '#a9b8e8', w: 2 }); ctx.restore();
    }
    line(-5, 104, 405, 104, { w: 5 });
    floor(630, GRAY);
  },
  elev(t) {
    fillAll('#cfd6e8'); rect(24, 100, 352, 620, { fill: '#eceff6' }); line(200, 100, 200, 720); floor(640, '#aeb8d6');
  },
  office(t) {
    fillAll('#eef0e4'); for (let i = 0; i < 3; i++) { rect(20 + i * 126, 60, 108, 130, { fill: SKY }); for (let k = 1; k < 6; k++) line(20 + i * 126, 60 + k * 21, 128 + i * 126, 60 + k * 21, { w: 1.6 }); }
    floor(470, '#d9dfc4'); rect(-10, 440, 420, 26, { fill: WOOD }); rect(28, 380, 74, 54, { fill: '#fff' }); line(65, 434, 65, 442); rect(326, 402, 40, 38, { fill: '#ffd3dd' });
  },
  hall(t, play) {
    fillAll('#f6dfe3'); for (const x of [0, 340]) for (let i = 0; i < 3; i++) curve([[x + i * 20 - 6, Y0], [x + i * 20 + 10, 120], [x + i * 20 - 4, 330]], { c: RED, w: 9 });
    if (!play) { rect(76, 84, 248, 48, { fill: '#fff' }); txt('긴급 전체 훈화', 200, 109, 25, { big: 1 }); } floor(330, WOOD);
  },
  food(t, play) {
    fillAll('#ffeccb'); if (play) { floor(450, WOOD); return; }
    rect(24, 84, 120, 62, { fill: '#fff' }); txt('돈가스 9천원', 84, 104, 20); txt('눈치 무료', 84, 127, 20);
    curve([[280, Y0], [282, 60]]); poly([[240, 96], [262, 60], [302, 60], [324, 96]], { fill: RED, close: true }); floor(450, WOOD);
  },
  meet(t) {
    fillAll('#e6ebf7'); rect(48, 40, 304, 150, { fill: '#fff' }); poly([[75, 85], [140, 110], [200, 98], [262, 142], [325, 172]], { c: RED, w: 5 }); txt('올해 실적', 105, 62, 20);
    poly([[-10, 470], [80, 390], [320, 390], [410, 470], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD });
  },
  hallway(t, off = 0) {
    fillAll('#f1ecd9'); for (let i = -1; i < 4; i++) { const x = i * 170 - off % 170; rect(x + 20, 190, 80, 200, { fill: '#d9a878' }); circ(x + 86, 295, 5, 5, { fill: HL }); }
    floor(390, '#d8b0b8');
  },
  safe(t) { fillAll('#dfe2ee'); rect(70, 90, 260, 260, { fill: '#a8b3d8' }); rect(92, 112, 216, 216, { fill: '#c4cde8' }); circ(200, 220, 46, 46, { fill: '#fff' }); for (let i = 0; i < 3; i++) { const a = t * .4 + i / 3 * TAU; line(200, 220, 200 + Math.cos(a) * 62, 220 + Math.sin(a) * 62, { w: 6 }); } floor(400, '#b7bfda'); },
  stage(t) {
    fillAll('#ffe9ea'); for (let i = 0; i < 9; i++) { const x = i * 50 - 2; poly([[x, 62], [x + 50, 62], [x + 25, 88]], { fill: [HL, PINK, SKY][i % 3], close: true }); }
    rect(70, 86, 260, 38, { fill: '#fff' }); txt('축 창립 50주년 경', 200, 106, 24, { big: 1, c: RED }); floor(570, WOOD);
  },
  sea(t) {
    fillAll('#ffd9a8'); circ(300, 210, 44, 44, { fill: '#ff8d6b' }); ctx.fillStyle = '#7fb4ee'; ctx.fillRect(-5, 260, 410, 180);
    for (let k = 0; k < 4; k++) { const p = []; for (let i = 0; i < 12; i++) p.push([i * 40 - 20, 266 + k * 42 + Math.sin(i * 1.6 + t * 2 + k) * 6]); curve(p, { c: k ? '#fff' : INK }); }
    floor(430, '#f6e3b0');
  },
  night(t) {
    fillAll('#a7b2e4'); circ(320, 90, 30, 30, { fill: HL }); for (const [x, h, n] of [[-10, 230, ''], [120, 280, '노래방'], [262, 210, '24시']]) { rect(x, 420 - h, 136, h, { fill: '#cfd6f3' }); if (n) { rect(x + 18, 440 - h, 100, 34, { fill: HL }); txt(n, x + 68, 458 - h, 22, { big: 1 }); } } floor(420, '#8d99cf');
  },
};
