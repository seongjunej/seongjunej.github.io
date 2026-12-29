'use strict';
/* 낙서풍 그리기 도구. 좌표는 400x700 기준이고, 긴 화면에서는 위아래로 Y0~Y1까지 더 그린다. */
const W = 400;
let Y0 = 0, Y1 = 700;
const INK = '#43204f', PAPER = '#fff3ec', HL = '#ffc93d', PINK = '#ff8fa0', RED = '#e23b3b',
  BLACK = '#14110f', SKIN = '#fff4e8', SKY = '#c4e3f7', GRAY = '#ddd3e0', ZOM = '#8fc46a', BASE = '#ffd9b8', WOOD = '#e8b98c', HAIR = '#a883bd';
let ctx = null, boil = 0, seq = 0;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
/* zom: 주인공의 좀비 진행도 0~1, made: 파운데이션을 바른 뒤인지 */
let zom = 0, made = false, sk = SKIN;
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
  if (m === 'none') return;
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
const SUIT = { me: '#fff', chair: '#c3b1e6', park: '#d8cfb4', choi: '#ffd3dd', lee: '#d2ecc9', sec: GRAY, gran: '#ffcf9f', wang: '#f6a6a0', guard: '#8fb0d6' };

/* 사람 한 명. 머리 중심이 (x,y), 머리 반지름 약 40 */
function person(type, x, y, s = 1, m = 'flat', o = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); if (o.rot) ctx.rotate(o.rot);
  const z = o.z ?? (type === 'me' ? zom : 0); sk = z ? mix(SKIN, ZOM, z) : SKIN;
  const len = o.len ?? 300;
  if (len) {
    poly([[-18, 32], [-46, 52], [-56, 84], [-58, len], [58, len], [56, 84], [46, 52], [18, 32]], { fill: SUIT[type], close: true });
    if (type === 'me') {
      poly([[-14, 42], [0, 84], [14, 42]], { c: RED, w: 3 }); rect(-13, 84, 26, 32, { fill: '#fff' }); circ(0, 95, 5, 5, { w: 2 }); line(-7, 108, 7, 108, { w: 2 });
    } else if (type !== 'gran' && type !== 'guard') {
      poly([[-14, 38], [0, 56], [14, 38]], { fill: '#fff' });
      if (type !== 'lee' && type !== 'sec') poly([[0, 54], [-7, 62], [0, 112], [7, 62]], { fill: type === 'chair' ? RED : INK, close: true });
    }
  }
  if (o.headRot) ctx.rotate(o.headRot);
  if (type === 'park') {
    rect(-36, -38, 72, 76, { fill: sk });
    for (let i = 0; i < 6; i++) curve([[-36 + i * 3, -36], [-10 + i * 6, -50 + i * 2], [34, -38 + i]], { w: 2.4 });
  } else if (type === 'choi') {
    for (let i = 0; i < 9; i++) { const a = Math.PI + i / 8 * Math.PI; circ(Math.cos(a) * 33, -12 + Math.sin(a) * 38, 13, 13, { fill: HAIR }); }
    circ(0, 0, 31, 42, { fill: sk });
  } else if (type === 'lee') {
    curve([[-44, 40], [-48, -20], [-28, -50], [0, -54], [28, -50], [48, -20], [44, 40], [30, 46], [0, 40], [-30, 46]], { fill: HAIR, close: true });
    circ(0, 2, 36, 37, { fill: sk }); poly([[-31, -13], [-20, -25], [-8, -14], [4, -25], [16, -14], [31, -17], [22, -36], [-20, -38]], { fill: HAIR, close: true });
  } else if (type === 'sec') {
    circ(0, -50, 17, 15, { fill: HAIR }); circ(0, -6, 41, 41, { fill: HAIR }); circ(0, 3, 35, 37, { fill: sk });
  } else if (type === 'gran') {
    circ(0, 0, 36, 37, { fill: sk });
    for (let i = 0; i < 11; i++) { const a = Math.PI * .92 + i / 10 * Math.PI * 1.16; circ(Math.cos(a) * 34, -8 + Math.sin(a) * 34, 12, 12, { fill: '#f3c6e0' }); }
    for (let i = 0; i < 4; i++) circ(-21 + i * 14, -27, 10, 9, { fill: '#f3c6e0' });
  } else if (type === 'wang') {
    circ(0, 2, 42, 39, { fill: sk }); curve([[-40, -14], [-46, -40], [-20, -62], [26, -60], [48, -36], [40, -12], [22, -26], [-18, -24]], { fill: HAIR, close: true });
  } else if (type === 'guard') {
    circ(0, 2, 38, 38, { fill: sk }); poly([[-40, -14], [-36, -44], [36, -44], [40, -14]], { fill: '#8fb0d6', close: true }); curve([[-44, -13], [0, -4], [44, -13]], { w: 8 }); circ(0, -30, 6, 6, { fill: HL });
  } else if (type === 'chair') {
    circ(0, 0, 42, 41, { fill: sk });
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) curve([[d * 40, -8 + i * 8], [d * 50, -10 + i * 9], [d * 55, -4 + i * 9]], { w: 3 });
    {
      for (let i = 0; i < 3; i++) curve([[-6 + i * 6, -42], [-9 + i * 8, -53], [-5 + i * 9, -60]], { w: 1.8 });
      curve([[-27, -22], [-20, -31], [-10, -35]], { c: '#fff', w: 6 });
    }
  } else {
    circ(0, 0, 37, 38, { fill: sk });
    poly([[-36, -10], [-33, -28], [-39, -36], [-22, -36], [-20, -50], [-6, -41], [5, -54], [12, -41], [29, -45], [28, -32], [39, -26], [36, -9], [24, -22], [10, -17], [-2, -24], [-15, -16], [-26, -21]], { fill: HAIR, close: true });
  }
  if (type === 'me' && made && o.z == null) { ctx.save(); ctx.beginPath(); ctx.ellipse(0, 3, 35, 36, 0, 0, TAU); ctx.clip(); ctx.fillStyle = BASE; ctx.beginPath(); ctx.ellipse(-3, 6, 35 - zom * 7, 34 - zom * 5, .2, 0, TAU); ctx.fill(); ctx.restore(); }
  if (z > .25 && m !== 'none') for (const d of [-1, 1]) curve([[d * 14 - 10, 7], [d * 14, 12], [d * 14 + 10, 7]], { w: 2 + z, c: mix('#d9a3b0', '#5c6b3a', z) });
  face(m, o.look || 0);
  if (m !== 'none' && (type === 'park' || type === 'sec')) { rect(-26, -13, 22, 18, { w: 2.6 }); rect(4, -13, 22, 18, { w: 2.6 }); line(-4, -5, 4, -5); }
  if (type === 'chair') { curve([[-22, 12], [-10, 5], [0, 10], [10, 5], [22, 12]], { w: 6 }); line(-23, -17, -8, -15, { w: 5 }); line(23, -17, 8, -15, { w: 5 }); }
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
/* ───────── 배경 ───────── */
function fillAll(c) { ctx.fillStyle = c; ctx.fillRect(-5, Y0 - 5, W + 10, Y1 - Y0 + 10); }
function floor(y, c) { ctx.fillStyle = c; ctx.fillRect(-5, y, W + 10, Y1 - y + 5); line(-10, y, W + 10, y); }
const BG = {
  bed(t) {
    fillAll('#dfe7fb'); rect(240, 90, 110, 130, { fill: '#fff6c9' }); line(295, 90, 295, 220); line(240, 155, 350, 155);
    floor(430, '#c4cdee'); rect(40, 360, 320, 150, { fill: '#fff' }); rect(20, 280, 26, 240, { fill: WOOD });
  },
  elev(t) {
    fillAll('#cfd6e8'); rect(24, 100, 352, 620, { fill: '#eceff6' }); line(200, 100, 200, 720); floor(640, '#aeb8d6');
  },
  office(t) {
    fillAll('#eef0e4'); for (let i = 0; i < 3; i++) { rect(20 + i * 126, 60, 108, 130, { fill: SKY }); for (let k = 1; k < 6; k++) line(20 + i * 126, 60 + k * 21, 128 + i * 126, 60 + k * 21, { w: 1.6 }); }
    floor(470, '#d9dfc4'); rect(-10, 440, 420, 26, { fill: WOOD }); rect(28, 380, 74, 54, { fill: '#fff' }); line(65, 434, 65, 442); rect(326, 402, 40, 38, { fill: '#ffd3dd' });
  },
  food(t, play) {
    fillAll('#ffeccb'); if (play) { floor(450, WOOD); return; }
    rect(24, 84, 120, 62, { fill: '#fff' }); txt('돈가스 9천원', 84, 104, 20); txt('눈치 무료', 84, 127, 20);
    curve([[280, Y0], [282, 60]]); poly([[240, 96], [262, 60], [302, 60], [324, 96]], { fill: RED, close: true }); floor(450, WOOD);
  },
  meet(t, play) {
    fillAll('#e6ebf7'); if (!play) rect(48, 40, 304, 150, { fill: '#fff' }); if (!play) poly([[75, 85], [140, 110], [200, 98], [262, 142], [325, 172]], { c: RED, w: 5 }); if (!play) txt('올해 실적', 105, 62, 20);
    poly([[-10, 470], [80, 390], [320, 390], [410, 470], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD });
  },
  hallway(t, off = 0) {
    fillAll('#f1ecd9'); for (let i = -1; i < 4; i++) { const x = i * 170 - off % 170; rect(x + 20, 190, 80, 200, { fill: '#d9a878' }); circ(x + 86, 295, 5, 5, { fill: HL }); }
    floor(390, '#d8b0b8');
  },
  bath(t) {
    fillAll('#d8eef0'); for (let y = Math.floor(Y0 / 60) * 60; y < Y1; y += 60) line(-5, y, 405, y, { w: 1.4, c: '#aecdd2', j: .4 }); for (let x = 20; x < 400; x += 60) line(x, Y0, x, Y1, { w: 1.4, c: '#aecdd2', j: .4 });
  },
  street(t) {
    fillAll('#cfe6f5'); for (const [x, h, c] of [[-10, 210, '#e9d3e6'], [96, 270, '#f3ddc8'], [200, 190, '#d9cdea'], [300, 250, '#f1d0d4']]) { rect(x, 400 - h, 108, h, { fill: c }); for (let i = 0; i < 6; i++) rect(x + 18 + (i % 2) * 44, 420 - h + Math.floor(i / 2) * 46, 26, 26, { fill: '#fff', w: 2 }); } floor(400, '#8d8397');
  },
  night(t) { fillAll('#6a5a8c'); for (let i = -1; i < 3; i++) rect(i * 170 + 20, 170, 84, 220, { fill: '#54467a' }); circ(330, 90, 26, 26, { fill: HL }); floor(390, '#4d3f70'); },
  rest(t) {
    fillAll('#ffdca8'); circ(310, 150, 42, 42, { fill: '#ff9b73' }); curve([[-20, 380], [90, 300], [230, 340], [330, 290], [430, 370]], { fill: '#d8c79a' }); floor(372, '#e6d5a2');
    for (const x of [50, 350]) { curve([[x - 26, 420], [x - 26, 360], [x, 340], [x + 26, 360], [x + 26, 420]], { fill: GRAY, close: true }); line(x, 362, x, 394); line(x - 10, 372, x + 10, 372); }
  },
};
/* 숨은 물건: 찢어진 연차 신청서 조각 */
function slip(x, y, t) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 4) * .16); ctx.globalAlpha = .6 + Math.sin(t * 4) * .3; circ(0, 0, 21, 21, { fill: HL, w: 0 }); ctx.globalAlpha = 1;
  poly([[-11, -14], [10, -12], [13, 2], [7, 6], [11, 14], [-6, 13], [-13, 5]], { fill: '#fff', close: true, w: 2.6 }); txt('연차', 0, -2, 12); ctx.restore();
}
