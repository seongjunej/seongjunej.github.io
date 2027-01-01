'use strict';
/* 말을 안 듣는 몸을 끌어서 조종하는 미션들. down/move/up은 (x, y, 포인터id)
   A.ease: 살살 1, 보통은 미션마다 1보다 크다 (1보다 크면 방해 요소도 나온다) / A.win(점수 0~100) / A.lose(이유) */
const noodle = (p, w = 15, c = '#fff') => { curve(p, { w: w + 5, j: .5 }); curve(p, { w, c, j: .5 }); };
const skin = () => mix(SKIN, ZOM, zom);
const hand = (x, y, r = 12, o = {}) => circ(x, y, r, r, { fill: o.fill || skin() });
const shoe = (x, y) => curve([[x - 13, y - 8], [x + 8, y - 9], [x + 19, y + 3], [x + 14, y + 9], [x - 13, y + 9]], { fill: INK, close: true });
function bigHand(x, y, rot = 0, s = 1, c = skin()) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  for (let i = 0; i < 4; i++) { const px = -14 + i * 9.5; curve([[px, -4], [px - 1, -24 - (i % 3 ? 5 : 0)], [px + 7, -24 - (i % 3 ? 5 : 0)], [px + 8, -4]], { fill: c, close: true }); }
  curve([[-15, 8], [-30, -2], [-27, -11], [-13, -3]], { fill: c, close: true }); circ(0, 6, 18, 17, { fill: c }); ctx.restore();
}
function strip() { ctx.fillStyle = PAPER; ctx.fillRect(-5, 64, 410, 40); line(-5, 104, 405, 104, { w: 2 }); }
function lives(n, max = 3) {
  for (let i = 0; i < max; i++) { const x = 392 - (max - i) * 32; circ(x, 84, 12, 12, { fill: i < n ? SKIN : ZOM, w: 2.4 }); line(x - 5, 82, x - 4, 82); line(x + 4, 82, x + 5, 82); if (i < n) line(x - 4, 89, x + 4, 89, { w: 2 }); else curve([[x - 5, 91], [x, 86], [x + 5, 91]], { w: 2 }); }
}
function clockBar(k) { strip(); rect(16, 76, 230, 16, { fill: '#fff' }); ctx.fillStyle = k < .25 ? RED : INK; ctx.fillRect(19, 79, 224 * clamp(k, 0, 1), 10); }
const note = (s, y = 660, c) => txt(s, 200, y, 27, { out: HL, c });
const PASS = [0, 50, 75, 100];

/* 시작 시범: 손가락이 길을 따라 움직인다. p가 0~1로 반복 */
function demoFinger(path, t) {
  const p = clamp((t % 2) / 1.5, 0, 1), L = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i][0], q[1] - path[i][1])), sum = L.reduce((a, b) => a + b, 0); let d = p * sum, i = 0; while (i < L.length - 1 && d > L[i]) d -= L[i++];
  const k = clamp(d / L[i], 0, 1), x = lerp(path[i][0], path[i + 1][0], k), y = lerp(path[i][1], path[i + 1][1], k);
  ctx.setLineDash([3, 14]); poly(path, { c: '#fff', w: 11, j: 0 }); poly(path, { c: RED, w: 6, j: 0 }); ctx.setLineDash([]);
  circ(x, y, 20 + Math.sin(t * 9) * 4, 20 + Math.sin(t * 9) * 4, { c: RED, w: 4 });
  curve([[x - 9, y + 4], [x - 7, y - 7], [x + 7, y - 7], [x + 9, y + 4], [x + 11, y + 34], [x + 34, y + 38], [x + 38, y + 66], [x + 26, y + 88], [x - 10, y + 88], [x - 28, y + 60], [x - 22, y + 48], [x - 8, y + 56]], { fill: '#fff', close: true, w: 4 });
}

/* 1. 한 박자 늦는 손으로 양치하기 */
function mBrush(A) {
  const T = A.ease > 1 ? 18 : 24, teeth = []; for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) teeth.push({ x: 143 + c * 38, y: 486 + r * 46, g: 1 });
  let t = 0, tx = 330, ty = 600, x = tx, y = ty, vx = 0, vy = 0, off = null, poke = 0, pt = 0, where = '', q = [], done = 0, sd = 0, jerk = 5, fx = 0, fy = 0; const hard = A.ease > 1;
  return {
    update(dt) {
      t += dt; pt -= dt; if (done) { done += dt; if (done > 1.3) A.win(PASS[3 - poke]); return; }
      if (hard) { const k = clamp((t - 2) / 3, 0, 1); fx = Math.sin(t * 1.5) * 42 * k; fy = Math.sin(t * 2.3) * 20 * k; } q.push([tx, ty]); const [gx, gy] = q.length > 15 * A.ease ? q.shift() : q[0]; const px = x, py = y;
      vx += ((gx - x) * 62 - vx * 9) * dt; vy += ((gy - y) * 62 - vy * 9) * dt; x += vx * dt; y += vy * dt;
      const mv = Math.hypot(x - px, y - py); sd -= dt;
      jerk -= dt; if (jerk < 0) { jerk = rand(2.6, 4.2); const a = rand(0, TAU); vx += Math.cos(a) * 520 * A.ease; vy += Math.sin(a) * 520 * A.ease; Snd.play('creak'); if (pt <= 0) { pt = -.05; where = ''; } A.shake(4); }
      for (const k of teeth) if (k.g > 0 && Math.hypot(x - fx - k.x, y - fy - k.y) < 29) { k.g -= mv / 115; if (sd < 0 && mv > 1) { Snd.play('brush'); sd = .09; } if (k.g <= 0) Snd.play('star'); }
      if (pt < -.3) for (const [ex, ey, r, s] of [[200, 428, 24, '거긴 코야!'], [146, 366, 30, '눈! 눈!'], [254, 366, 30, '눈! 눈!']]) if (Math.hypot(x - fx - ex, y - fy - ey) < r) { poke++; pt = .8; if (poke >= 3) { Snd.play('choo'); return A.lose('poke'); } where = s; vx = rand(-1, 1) * 260; vy = 330; Snd.play('choo'); A.shake(7); break; }
      if (teeth.every(k => k.g <= 0)) { done = .01; Snd.play('plop'); } else if (t > T) A.lose('late');
    },
    draw() {
      BG.bath(t); rect(26, 126, 348, 500, { fill: '#eef9fb', w: 5 }); ctx.save(); ctx.translate(fx, fy); person('me', 200, 396, 3.35, 'none', { len: 100 });
      for (const d of [-1, 1]) { if (pt > 0) curve([[200 + d * 54 - 24, 368], [200 + d * 54, 352], [200 + d * 54 + 24, 368]], { w: 6 }); else { circ(200 + d * 54, 366, 25, 21, { fill: '#fff', w: 4 }); circ(200 + d * 54 + clamp((x - 200) / 40, -6, 6), 368, 7, 7, { fill: INK }); } curve([[200 + d * 54 - 24, 332], [200 + d * 54, 324], [200 + d * 54 + 24, 332]], { w: 6 }); }
      curve([[186, 414], [178, 434], [200, 442], [222, 434], [214, 414]], { w: 4 });
      curve([[106, 506], [126, 460], [200, 456], [274, 460], [294, 506], [270, 556], [200, 566], [130, 556]], { fill: '#8e3a52', close: true, w: 6 });
      teeth.forEach((k, i) => { const fall = done && i === 2 ? done * done * 260 : 0; rect(k.x - 16, k.y - 18 + fall, 32, 36, { fill: k.g > 0 ? mix('#ffffff', '#e2b23a', k.g) : '#fff' }); if (k.g <= 0 && !done) { line(k.x - 6, k.y - 8, k.x + 1, k.y - 11, { w: 2, c: '#9fd4e6' }); } });
      ctx.restore();
      if (!done) { noodle([[392, 710], [lerp(392, x + 104, .5) + 14, lerp(710, y + 40, .5)], [x + 104, y + 36]], 26); poly([[x + 118, y + 22], [x - 6, y + 2]], { w: 12, c: '#5ba9d6' }); rect(x - 20, y - 14, 38, 15, { fill: '#fff' }); circ(x, y - 15, 10, 5, { fill: '#9fe0ea', w: 2 }); bigHand(x + 100, y + 28, -.9, .85); if (off) { ctx.globalAlpha = .5; circ(tx, ty, 13, 13, { c: RED, w: 3 }); ctx.globalAlpha = 1; } }
      if (pt > 0) txt(where, 200, 290, 40, { big: 1, c: RED, out: '#fff' });
      clockBar(1 - t / T); lives(3 - poke);
      note(done ? '톡. ……방금 이 하나 빠졌나?' : t < 6 ? '화면을 끌어서 누런 이 닦기' : jerk > 0 && jerk < .7 ? '으… 경련이…!' : '코랑 눈은 피해서!');
    },
    down(a, b) { off = [tx - a, ty - b]; }, move(a, b) { if (off) { tx = clamp(a + off[0], 40, 370); ty = clamp(b + off[1], 300, 640); } }, up() { off = null; },
    get dbg() { return { x, y, fx, fy, teeth, aim(a, b) { tx = a; ty = b; } }; },
  };
}

/* 2. 안 굽혀지는 다리로 횡단보도 건너기 */
function mWalk(A) {
  const T = 24, GOAL = 1200, G = 590, f = [{ x: -18, y: 0, t: 0 }, { x: 18, y: 0, t: 0 }]; let t = 0, cam = 0, id = null, act = -1, off = 0, tilt = 0, down = 0, life = 3, d0 = 1, slipT = 0; const peel = []; if (A.ease > 1) for (let X = 190; X < GOAL - 60; X += rand(120, 200)) peel.push(X);
  const fallDown = () => { down = 1.1; act = -1; id = null; life--; Snd.play('bad'); A.shake(12); if (life <= 0) A.lose('fall'); };
  const cx = () => (f[0].x + f[1].x) / 2, sx = X => X - cam + 170;
  return {
    update(dt) {
      t += dt; cam += (cx() - cam) * Math.min(1, dt * 5);
      if (down > 0) { down -= dt; if (down <= 0) { tilt = 0; f.forEach(q => { q.x = cx() + (q === f[0] ? -18 : 18); q.y = 0; }); } return; }
      f.forEach((q, i) => { if (i === act) { const o = f[1 - i]; q.x += (clamp(q.t, o.x - 90, o.x + 118) - q.x) * Math.min(1, dt * 11); q.y = Math.min(30, q.y + 160 * dt); } else if (q.y > 0) { q.y = Math.max(0, q.y - 330 * dt); if (!q.y) { Snd.play('bonk'); A.shake(3); const b = peel.findIndex(X => Math.abs(X - q.x) < 23); if (b >= 0) { peel.splice(b, 1); slipT = 1.2; fallDown(); } } } });
      if (act >= 0) tilt += dt * .8 * A.ease; else tilt = Math.max(0, tilt - dt * 2.6);
      d0 = act >= 0 ? (act ? 1 : -1) : d0;
      slipT -= dt; if (tilt > 1 && down <= 0) fallDown(); if (life <= 0) return;
      if (cx() > GOAL) A.win(PASS[life]); else if (t > T) { Snd.play('ring'); A.lose('late'); }
    },
    draw() {
      BG.street(t); const o = ((cam % 96) + 96) % 96; for (let i = -1; i < 6; i++) { const x = i * 96 - o; poly([[x, 560], [x + 52, 560], [x + 26, Y1 + 10], [x - 40, Y1 + 10]], { fill: '#fff', close: true, w: 2 }); }
      const e = sx(GOAL + 40); if (e < 480) { rect(e, 552, 400, 200, { fill: '#e5cfc0' }); txt('회사 쪽', e + 60, 584, 24); }
      rect(322, 214, 50, 90, { fill: INK }); circ(347, 236, 15, 15, { fill: t > T * .75 ? RED : '#6b4a77' }); circ(347, 276, 15, 15, { fill: t > T * .75 ? '#6b4a77' : '#4fb8e0' }); line(347, 304, 347, 550, { w: 6 }); txt(Math.ceil(T - t), 347, 190, 32, { big: 1, c: t > T * .75 ? RED : INK });
      for (const X of peel) { const u = sx(X); if (u > -40 && u < 440) { for (const k of [-1, 0, 1]) curve([[u, G - 13], [u + k * 13, G - 6], [u + k * 21, G + 6]], { c: INK, w: 11 }); for (const k of [-1, 0, 1]) curve([[u, G - 13], [u + k * 13, G - 6], [u + k * 21, G + 6]], { c: '#ffd94a', w: 7 }); } }
      const gx = sx(t * 82 - 260); if (gx > -60 && gx < 460) { person('gran', gx, 432 + Math.sin(t * 9) * 4, .8, 'smile', { len: 150 }); bubble('총각, 먼저 가~', clamp(gx, 90, 310), 352, 180, gx, 388, { size: 21 }); }
      const bx = sx(cx()), rot = (down > 0 ? 1.45 : tilt * .5) * d0, hy = G - 128;
      ctx.save(); ctx.translate(bx, G); ctx.rotate(rot); ctx.translate(-bx, -G);
      f.forEach((q, i) => { const X = bx + (q.x - cx()), Y = G - q.y; noodle([[bx + (i ? 12 : -12), hy], [X, Y - 12]], 18, '#c3b1e6'); line(X - 9, (hy + Y) / 2 - 4, X + 9, (hy + Y) / 2 - 4, { w: 2 }); shoe(X, Y - 6); });
      person('me', bx, hy - 124, .98, down > 0 ? 'shock' : tilt > .5 ? 'panic' : 'flat', { len: 130 }); for (const d of [-1, 1]) { const a = tilt * 60; noodle([[bx + d * 44, hy - 64], [bx + d * 70, hy - 34 - a * .5], [bx + d * 78, hy - 2 - a]], 14); hand(bx + d * 78, hy - 2 - a); }
      ctx.restore();
      if (down <= 0 && act < 0) { const i = f[0].x <= f[1].x ? 0 : 1; ctx.globalAlpha = .6 + Math.sin(t * 7) * .35; circ(bx + f[i].x - cx() + 2, G - 6, 30, 26, { c: RED, w: 4 }); ctx.globalAlpha = 1; }
      clockBar(1 - t / T); lives(life); rect(20, 116, 270, 14, { fill: '#fff' }); ctx.fillStyle = PINK; ctx.fillRect(23, 119, 264 * clamp(cx() / GOAL, 0, 1), 8);
      note(t < 6 ? '뒷발을 잡고 앞으로 끌기, 번갈아서!' : slipT > 0 ? '미끄덩! 바나나!' : tilt > .5 ? '내려놔! 넘어진다!' : '무릎이… 안 굽혀진다', 672, tilt > .5 ? RED : INK);
    },
    down(x, y, i) { if (id != null || down > 0) return; const X = k => sx(cx()) + f[k].x - cx(), k = Math.abs(x - X(0)) < Math.abs(x - X(1)) ? 0 : 1; if (Math.abs(x - X(k)) < 75 && y > 440) { const same = Math.abs(f[0].x - f[1].x) < 30; act = same ? (f[0].x <= f[1].x ? 0 : 1) : k; id = i; off = f[act].x - x - cam; f[act].t = f[act].x; Snd.play('creak'); } },
    move(x, y, i) { if (i === id && act >= 0) f[act].t = x + off + cam; }, up(i) { if (i === id) { id = null; act = -1; } },
    get dbg() { return { f, act, tilt, down, peel, step(k, X) { act = k; f[k].t = X; }, drop() { act = -1; } }; },
  };
}

/* 3. 뒤로 돌아간 목 돌려놓기 */
function turnHead(x, y, s, a, m) {
  const c = Math.cos(a), sn = Math.sin(a); ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  circ(0, 0, 37, 38, { fill: skin() });
  if (c < .25) curve([[-38, 14], [-41, -18], [-22, -44], [4, -52], [26, -42], [41, -16], [38, 14], [14, 24], [-14, 24]], { fill: HAIR, close: true });
  else poly([[-36, -10], [-33, -28], [-39, -36], [-22, -36], [-20, -50], [-6, -41], [5, -54], [12, -41], [29, -45], [28, -32], [39, -26], [36, -9], [24 + sn * 9, -22], [10 + sn * 9, -17], [-2 + sn * 9, -24], [-15 + sn * 9, -16], [-26, -21]], { fill: HAIR, close: true });
  if (c > .08) { ctx.beginPath(); ctx.arc(0, 0, 37, 0, TAU); ctx.clip(); ctx.translate(sn * 32, 0); ctx.scale(Math.max(.2, c), 1); face(m); } else curve([[-5, -8], [2, -14], [7, -6], [1, -2]], { w: 2 });
  ctx.restore();
}
function mNeck(A) {
  const WHO = [['park', '반 대리, 좋은 아침.'], ['lee', '대리님 안녕하세요~'], ['choi', '어, 왔어? 얼굴이 왜 그래?'], ['guard', '수고하십니다!'], ['chair', '자네가 반 대리인가?']];
  let n = 0, a = 2.6, w = 0, st = 'bow', s = 0, d = 4.6 / A.ease, life = 3, id = null, lx = 0, t = 0, ck = 0; const err = () => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), TOL = A.ease > 1 ? .4 : .5;
  return {
    update(dt) {
      t += dt; s += dt; const pa = a; a += w * dt; w *= Math.exp(-3 * dt); if (id == null && st === 'bow') w += Math.sin(t * 2.3) * n * .35 * dt * A.ease;
      if (Math.floor(a / .5) !== Math.floor(pa / .5)) Snd.play('creak');
      if (st === 'bow' && s > d) { st = 'look'; s = 0; id = null; w = 0; ck = err() < TOL ? 1 : 0; if (!ck) { life--; A.shake(10); Snd.play('alert'); if (life <= 0) return A.lose(); } else Snd.play('star'); }
      else if (st === 'look' && s > 1.35) { if (n === 4) return A.win(PASS[life]); n++; st = 'bow'; s = 0; d = (4.1 - n * .42) / A.ease * (A.ease > 1 ? rand(.78, 1.08) : 1); w = pick([-1, 1]) * rand(6, 10); a += Math.PI * .8; Snd.play('whoosh'); }
    },
    draw() {
      BG.office(t); const [k, say] = WHO[n], bow = st === 'bow', up = bow ? clamp((d - s) / .5, 0, 1) * clamp(s / .3, 0, 1) : 0;
      person(k, 296, 270 + up * 66, 1.15, bow ? 'none' : ck ? 'smile' : 'shock', { len: 330 - up * 60, look: -1, headRot: 0 }); if (bow && up > .3) { ctx.save(); circ(296, 256 + up * 66, 52, 42, { fill: k === 'chair' ? SKIN : HAIR }); ctx.restore(); }
      ctx.fillStyle = '#e2d6c8'; ctx.fillRect(-5, 560, 410, 400); line(-5, 560, 405, 560);
      person('me', 126, 392, 1.35, 'none', { len: 220 }); ctx.save(); ctx.translate(126, 392); ctx.scale(1.35, 1.35); rect(-13, 24, 26, 20, { fill: skin(), w: 2 }); ctx.restore(); turnHead(126, 388, 1.42, a, bow ? 'panic' : ck ? 'smile' : 'shock');
      if (bow) { const ok = err() < TOL; curve([[60, 470], [126, 496], [192, 470]], { c: ok ? '#3d9ac0' : RED, w: 6 }); const di = Math.sin(a) > 0 ? -1 : 1; if (!ok) poly([[126 + di * 58, 458], [126 + di * 74, 470], [126 + di * 58, 484]], { c: RED, w: 6 }); txt(ok ? '앞!' : '돌아갔다', 126, 526, 27, { out: '#fff', c: ok ? '#22789c' : RED }); }
      bubble(bow ? (n && s < 1 ? '(꾸벅)' : `(꾸벅) ${n ? '' : '인사 중…'}`) : ck ? say : '목이… 뒤에?!', 258, 146, 260, 300, 206, { size: 25, fill: bow ? '#fff' : ck ? HL : PINK });
      clockBar(bow ? 1 - s / d : 1); lives(life); note(n === 0 && bow ? '좌우로 쓸어서 얼굴을 앞으로!' : `인사 ${n + 1}/5`);
    },
    down(x, y, i) { if (id == null && st === 'bow') { id = i; lx = x; w *= .3; } }, move(x, y, i) { if (i === id) { const dx = x - lx; lx = x; a += dx * .012; w = lerp(w, dx * .5, .35); w = clamp(w, -9, 9); } }, up(i) { if (i === id) id = null; },
    get dbg() { return { a, w, st, err: err() }; },
  };
}

/* 5. 초록 얼굴에 파운데이션 문지르기 */
function mMakeup(A) {
  const T = 20, C = [200, 372], R = [118, 126], cell = []; let t = 0, id = null, x = 320, y = 600, drops = [], nx = 3.5, open = 0, cov = 0, sd = 0; const NEED = A.ease > 1 ? .92 : .88;
  for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const u = i * 13, v = j * 14; if ((u / (R[0] - 5)) ** 2 + (v / (R[1] - 5)) ** 2 > 1 || v < -74 + Math.abs(u) * .12) continue; cell.push({ x: C[0] + u, y: C[1] + v, p: 0 }); }
  return {
    update(dt) {
      if (open) { open += dt; if (open > 1.5) cov >= NEED ? A.win(cov >= NEED + .05 ? 100 : cov >= NEED + .03 ? 75 : 55) : A.lose(); return; }
      t += dt; sd -= dt; nx -= dt; if (nx <= 0) { nx = 2.5 / A.ease ** 2; drops.push({ x: C[0] + rand(-70, 70), y: C[1] - 70, v: 92 * A.ease }); }
      for (const q of drops) { q.y += q.v * dt; q.x += Math.sin(q.y * .06) * .5; for (const c of cell) if (Math.abs(c.x - q.x) < 11 && Math.abs(c.y - q.y) < 9) c.p = 0; } drops = drops.filter(q => q.y < C[1] + 130);
      cov = cell.filter(c => c.p > .5).length / cell.length; if (t > T || (cov >= .985 && t > 15)) { open = .01; id = null; Snd.play('ding'); }
    },
    draw() {
      BG.bath(t); rect(40, 118, 320, 440, { fill: '#eef9fb', w: 5 }); const o = made, z = zom; made = false; person('me', ...C, 3.35, 'none', { len: 100, z: .92 }); made = o;
      ctx.save(); ctx.beginPath(); ctx.ellipse(C[0], C[1], R[0] + 3, R[1], 0, 0, TAU); ctx.clip(); ctx.fillStyle = BASE; for (const c of cell) if (c.p > .1) { ctx.beginPath(); ctx.arc(c.x, c.y, 13 * c.p, 0, TAU); ctx.fill(); } ctx.restore();
      poly([[-36, -10], [-33, -28], [-39, -36], [-22, -36], [-20, -50], [-6, -41], [5, -54], [12, -41], [29, -45], [28, -32], [39, -26], [36, -9], [24, -22], [10, -17], [-2, -24], [-15, -16], [-26, -21]].map(q => [C[0] + q[0] * 3.35, C[1] + q[1] * 3.35]), { fill: HAIR, close: true, w: 9 });
      ctx.save(); ctx.translate(...C); ctx.scale(3.35, 3.35); face(open ? (cov >= NEED ? 'smile' : 'shock') : 'panic'); ctx.restore();
      for (const q of drops) curve([[q.x - 7, q.y], [q.x, q.y - 16], [q.x + 7, q.y], [q.x, q.y + 8]], { fill: '#8fd0ee', close: true });
      const k = t / T; rect(312, 440, 100, 230, { fill: WOOD }); circ(328, 560, 6, 6, { fill: HL });
      if (open) { rect(312, 440, 100, 230, { fill: '#5e4a6b' }); person('choi', 352, 500, .8, cov >= NEED ? 'smile' : 'shock', { len: 130, look: -1 }); bubble(cov >= NEED ? (cov > .94 ? '오늘 피부 좋네!' : '화장품 바꿨어? 두껍다…') : '브, 브로콜리?!', 190, 590, 260, 330, 520, { size: 27, fill: HL }); }
      else { for (let i = 0; i < Math.floor(k * 9); i++) txt('뚜벅', 60 + (i % 5) * 62, 590 + (i > 4 ? 26 : 0), 21, { rot: i % 2 ? .1 : -.1 }); circ(x, y, 33, 27, { fill: '#ffeeda', w: 4 }); circ(x, y - 4, 20, 14, { fill: BASE, w: 2 }); hand(x + 23, y + 20, 13); }
      clockBar(1 - k); rect(20, 114, 270, 16, { fill: '#fff' }); ctx.fillStyle = cov >= NEED ? '#3d9ac0' : ZOM; ctx.fillRect(23, 117, 264 * cov, 10); line(23 + 264 * NEED, 108, 23 + 264 * NEED, 136, { c: RED, w: 5 }); txt('여기까지', 23 + 264 * NEED, 148, 17, { c: RED, out: '#fff' }); txt(`가림 ${Math.round(cov * 100)}%`, 318, 84, 23, { c: cov >= NEED ? '#22789c' : RED }); if (!open) note(t < 6 ? '퍼프를 문질러 초록색 덮기' : drops.length ? '땀이 지운다! 다시 발라!' : '구석까지 꼼꼼하게!');
    },
    down(a, b, i) { id = i; this.move(a, b, i); }, up(i) { if (i === id) id = null; },
    move(a, b, i) { if (i !== id || open) return; const n = Math.ceil(Math.hypot(a - x, b - y) / 12) || 1, ox = x, oy = y; if (Math.hypot(a - x, b - y) > 160) { x = a; y = b; } for (let k = 1; k <= n; k++) { const u = lerp(ox, a, k / n), v = lerp(oy, b, k / n); if (Math.hypot(a - ox, b - oy) > 160 && k < n) continue; for (const c of cell) if (Math.hypot(c.x - u, c.y - v) < 22) c.p = Math.min(1, c.p + .17); } x = a; y = b; if (sd < 0) { Snd.play('brush'); sd = .1; } },
    get dbg() { return { cell, cov, open, down: (a, b) => { id = 9; this.move(a, b, 9); }, mv: (a, b) => this.move(a, b, 9) }; },
  };
}

/* 6. 악수하다 빠진 내 손 되찾기 */
function mShake(A) {
  const T = 38, home = [112, 548]; let t = 0, lv = 0, x = home[0], y = home[1], tx = x, ty = y, off = null, st = 'talk', s = 0, d = 2.6, on = 0, got = 0, life = 3, ph = 0;
  const H = p => [252 + Math.cos(p * [1.2, 1.5, 1.8][lv]) * [52, 72, 84][lv], 338 + Math.sin(p * [1.6, 2.1, 2.5][lv]) * [34, 46, 54][lv]], go = (a, b) => { st = a; s = 0; d = b; };
  const say = ['그래서 내가 말이야, 악수 하나로!', '손맛이 아주 좋아, 자네!', '이 손 놓치기 싫구먼, 하하!'];
  return {
    update(dt) {
      t += dt; s += dt; if (!got) ph += dt * A.ease;
      if (got) { got += dt; if (got > 1.4) { if (lv === 2) return A.win(PASS[life]); lv++; got = 0; on = 0; Snd.play('plop'); go('talk', 2.2); } x = lerp(x, home[0], .1); y = lerp(y, home[1], .1); tx = x; ty = y; return; }
      if (s > d) { if (st === 'talk') { go('warn', .72 / A.ease); Snd.play('hm'); } else if (st === 'warn') go('look', 1); else go('talk', rand(1.5, 2.5)); }
      const D = Math.hypot(tx - x, ty - y), m = Math.min(D, 520 * dt); if (D > 1) { x += (tx - x) / D * m; y += (ty - y) / D * m; }
      if (st === 'look' && s > .15 && y < 480) { life--; off = null; tx = home[0]; ty = home[1]; Snd.play('alert'); A.shake(10); if (life <= 0) return A.lose(); go('caught', 1.1); }
      if (st === 'caught') { x = lerp(x, home[0], .15); y = lerp(y, home[1], .15); }
      const h = H(ph); if (Math.hypot(h[0] - x, h[1] + 24 - y) < 34 && st !== 'caught') { on += dt; if (on > .4) { got = .01; off = null; Snd.play('star'); A.say(['찰칵! ……어, 또 빠진다', '찰칵! 제발 붙어 있어!', '찰칵! 손 되찾기 성공'][lv]); } } else on = Math.max(0, on - dt * .6);
      if (t > T) A.lose('late');
    },
    draw() {
      BG.meet(t, 1); const see = st === 'look' || st === 'caught', h = H(ph); person('wang', 226, 236, 1.25, st === 'caught' ? 'shock' : see ? 'flat' : st === 'warn' ? 'smug' : 'smile', { len: 170, look: see ? -1 : 1, headRot: see ? 0 : Math.sin(t * 3) * .07 });
      poly([[-10, 440], [410, 440], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD, close: true });
      person('me', 74, 520, 1.12, st === 'caught' ? 'shock' : got ? 'smile' : 'panic', { look: 1 });
      if (!got && st === 'talk') { ctx.globalAlpha = .6 + Math.sin(t * 7) * .35; circ(h[0], h[1], 46, 46, { c: '#3d9ac0', w: 5 }); ctx.globalAlpha = 1; }
      if (!got) { noodle([[286, 300], [350, 340], [h[0] + 40, h[1] + 16]], 22, '#f6a6a0'); bigHand(h[0], h[1], -.25 + Math.sin(ph * 4) * .2, 1); hand(h[0] + 25, h[1] + 8, 15, { fill: SKIN }); hand(h[0] + 16, h[1] + 20, 8, { fill: SKIN }); }
      noodle([[108, 610], [lerp(108, x, .4) + 26, lerp(610, y, .35) + 22], [x, y]], 18); if (got) bigHand(x, y - 18, 0, .95); else { circ(x, y, 11, 6, { fill: skin() }); if (on > 0) circ(x, y - 8, 38, 38, { c: '#3d9ac0', w: 3 + on * 14 }); }
      bubble(st === 'caught' ? '자네 손이… 여기 있네?!' : see ? '응? 뭐 하나?' : st === 'warn' ? '그렇지 않나, 반 대리?' : say[lv], 200, 148, 330, 230, 188, { size: 25, fill: st === 'talk' ? '#fff' : see ? PINK : HL });
      if (st === 'warn' || see) txt('손목 숨겨! ↓', 290, 520, 32, { out: '#fff', c: RED }); line(150, 490, 400, 490, { w: 2, c: '#b98a62' });
      clockBar(1 - t / T); lives(life); note(t < 6 ? '손목을 끌어서 내 손에 갖다 대기' : `되찾기 ${lv + (got ? 1 : 0)}/3`);
    },
    down(a, b) { if (st !== 'caught' && !got && Math.hypot(a - x, b - y) < 95) off = [x - a, y - b]; }, move(a, b) { if (off) { tx = clamp(a + off[0], 40, 380); ty = clamp(b + off[1], 240, 640); } }, up() { off = null; tx = x; ty = y; },
    get dbg() { return { x, y, st, got, h: H(ph), home, aim(a, b) { tx = a; ty = b; } }; },
  };
}

/* 8. 턱을 잡아당겨 입 모양 만들기 */
const VOW = { 아: [.55, .95, 'va'], 이: [.98, .1, 'vi'], 오: [.12, .62, 'vo'], 우: [.02, .12, 'vu'] };
const LINES = [['우리가 다 모이자', '우이아아오이아'], ['자 주가 보시지', '아우아오이이'], ['이 자리 지키자', '이아이이이아']];
function mSpeech(A) {
  let t = 0, li = 0, k = 0, s = 0, w = .5, o = .35, id = null, lx = 0, ly = 0, hit = 0, miss = 0, rest = 1.2, out = [], pop = 0; const MAX = A.ease > 1 ? 4 : 5; const lim = () => (1.45 - li * .17) / A.ease;
  const cur = () => VOW[LINES[li][1][k]], near = () => Math.hypot(w - cur()[0], (o - cur()[1]) * 1.1) < (A.ease > 1 ? .17 : .2);
  const next = ok => { out.push(ok); hit = 0; s = 0; pop = .3; if (ok) Snd.play(cur()[2]); else { miss++; Snd.play('moan'); A.shake(5); if (miss >= MAX) return A.lose(); } if (++k >= LINES[li][1].length) { if (li === 2) return A.win(miss === 0 ? 100 : miss < 2 ? 92 : miss < 4 ? 75 : 50); li++; k = 0; out = []; rest = 1.5; Snd.play('giggle'); } };
  return {
    update(dt) { t += dt; pop -= dt; if (id == null) { w = lerp(w, .5, 1 - Math.exp(-3 * dt)); o = lerp(o, .35, 1 - Math.exp(-3 * dt)); } if (rest > 0) { rest -= dt; return; } s += dt; if (near()) { hit += dt; if (hit > .13) next(true); } else { hit = 0; if (s > lim()) next(false); } },
    draw() {
      BG.meet(t, 1); person('park', 46, 250, .62, miss > 3 ? 'angry' : 'flat', { len: 150, look: 1 }); person('lee', 354, 250, .62, miss > 2 ? 'shock' : 'flat', { len: 150, look: -1 });
      const L = LINES[li], ch = [...L[0]], n = ch.filter(c => c !== ' ').length; rect(14, 116, 372, 74, { fill: '#fff' }); let x = 200 - (ch.length - 1) * 17, q = 0; for (const c of ch) { if (c !== ' ') { const now = q === k && rest <= 0; if (now) circ(x, 144, 20, 21, { fill: HL, w: 2 }); txt(out[q] === false ? '어' : c, x, 144, now ? 32 : 28, { big: 1, c: q < k ? (out[q] ? '#22789c' : RED) : INK }); txt(L[1][q], x, 176, 18); q++; } x += 34; }
      person('me', 200, 392, 3.1, 'none', { len: 100 }); for (const d of [-1, 1]) { circ(200 + d * 48, 372, 22, 19, { fill: '#fff', w: 4 }); circ(200 + d * 48, 372 + o * 5, 7, 7, { fill: INK }); curve([[200 + d * 48 - 22, 338 - o * 8], [200 + d * 48, 328 - o * 12], [200 + d * 48 + 22, 338 - o * 8]], { w: 6 }); }
      const m = (W2, O) => [24 + W2 * 58, 7 + O * 56], [rx, ry] = m(w, o), top = 428, col = made ? BASE : skin();
      curve([[200 - 78, top + 6], [200 - 72, top + ry * 1.5 + 20], [200 - 30, top + ry * 2 + 44], [200 + 30, top + ry * 2 + 44], [200 + 72, top + ry * 1.5 + 20], [200 + 78, top + 6]], { fill: col, w: 8 });
      circ(200, top + ry + 8, rx, ry, { fill: '#8e3a52', w: 6 }); if (ry > 22) curve([[200 - rx * .5, top + ry * 1.7], [200, top + ry * 1.35], [200 + rx * .5, top + ry * 1.7]], { fill: PINK, close: true, w: 2 });
      if (rest <= 0) { const c = cur(), [a, b] = m(c[0], c[1]); ctx.setLineDash([9, 8]); circ(200, top + b + 8, a, b, { c: near() ? '#3d9ac0' : RED, w: 5, j: 0 }); ctx.setLineDash([]); txt(`"${LINES[li][1][k]}"`, 338, 470, 56, { big: 1, out: '#fff', c: RED }); rect(290, 512, 96, 12, { fill: '#fff' }); ctx.fillStyle = RED; ctx.fillRect(292, 514, 92 * (1 - s / lim()), 8); }
      const jy = top + ry * 2 + 40; hand(200 + (w - .5) * 60 - 12, jy, 15); hand(200 + (w - .5) * 60 + 14, jy + 2, 15); if (pop > 0 && out[out.length - 1] === false) txt('으어어…', 78, 470, 40, { big: 1, out: '#fff', c: '#5b8a38', rot: -.1 });
      strip(); txt(`발표 ${li + 1}/3`, 58, 84, 23); txt(`으어어 ${miss}/${MAX}`, 324, 84, 23, { c: miss > 3 ? RED : INK }); if (rest <= 0 && !near()) { const c = cur(), dw = c[0] - w, dO = c[1] - o, jx = 200 + (w - .5) * 60; if (Math.abs(dO) > .15) { const y0 = jy + (dO > 0 ? 30 : -6), y1 = y0 + (dO > 0 ? 40 : -44); line(jx, y0, jx, y1, { c: RED, w: 7 }); poly([[jx - 13, y1 - Math.sign(dO) * 14], [jx, y1], [jx + 13, y1 - Math.sign(dO) * 14]], { c: RED, w: 7 }); } if (Math.abs(dw) > .15) { const g = Math.sign(dw), x0 = jx + g * 34, x1 = x0 + g * 42; line(x0, jy, x1, jy, { c: RED, w: 7 }); poly([[x1 - g * 14, jy - 13], [x1, jy], [x1 - g * 14, jy + 13]], { c: RED, w: 7 }); } }
      note(rest > 0 && li ? '(짝짝… 짝…?)' : t < 9 ? '턱을 화살표 쪽으로 끌기' : '점선에 입을 맞추기');
    },
    down(x, y, i) { if (id == null) { id = i; lx = x; ly = y; } }, move(x, y, i) { if (i === id) { w = clamp(w + (x - lx) / 105, 0, 1); o = clamp(o + (y - ly) / 115, 0, 1); lx = x; ly = y; } }, up(i) { if (i === id) id = null; },
    get dbg() { return { w, o, cur: cur(), rest, set(a, b) { id = 9; w = a; o = b; } }; },
  };
}

/* 10. 고기로 기어가는 몸 붙잡기 */
function mParts(A) {
  const M = [200, 214], home = { la: [138, 520], ra: [262, 520], hd: [200, 442], ll: [172, 624], rl: [228, 624] }, SET = [['la', 'ra'], ['la', 'ra', 'hd'], ['la', 'ra', 'hd', 'll', 'rl']], D = 13;
  const P = Object.keys(home).map((k, i) => ({ k, x: home[k][0], y: home[k][1], in: 1, w: .6 + i * .9, id: null, t: i })); let t = 0, ph = 0, pt = 0, life = 3, msg = '', mt = 0;
  return {
    update(dt) {
      t += dt; pt += dt; mt -= dt; if (pt > D) { if (ph === 2) return A.win(PASS[life]); ph++; pt = 0; P.forEach(p => { p.in = 1; p.id = null; [p.x, p.y] = home[p.k]; p.w = rand(.4, 1.8); }); msg = ph === 1 ? '머리까지 빠졌다!' : '다리도 배고프단다!'; mt = 1.8; Snd.play('plop'); }
      for (const p of P) {
        if (!SET[ph].includes(p.k)) continue; p.t += dt; const h = home[p.k];
        if (p.id != null) { const kx = p.tx, ky = p.ty; p.x += (kx - p.x) * Math.min(1, dt * 15); p.y += (ky - p.y) * Math.min(1, dt * 15); if (Math.hypot(p.x - h[0], p.y - h[1]) < 34) { p.in = 1; p.id = null; [p.x, p.y] = h; p.w = rand(.5, 1.5) / A.ease; Snd.play('star'); } }
        else if (p.in) { p.w -= dt; if (p.w <= 0) { p.in = 0; p.y -= 38; Snd.play('plop'); } }
        else {
          const dx = M[0] - p.x, dy = M[1] - p.y, L = Math.hypot(dx, dy) || 1, leg = p.k[1] === 'l', v = (p.k === 'hd' ? 76 : leg ? (p.t % 1 < .4 ? 185 : 5) : 42 + 62 * Math.max(0, Math.sin(p.t * 7))) * A.ease * (1 + ph * .06), sw = p.k === 'hd' ? Math.sin(p.t * 1.8) * 50 : Math.cos(p.t * 2.4) * 16;
          p.x += (dx / L * v - dy / L * sw) * dt; p.y += (dy / L * v + dx / L * sw * .3) * dt;
          if (L < 46) { life--; p.in = 1; [p.x, p.y] = h; p.w = 2; msg = { la: '왼팔이 한 점 집었다!', ra: '오른팔이 쌈을 쌌다!', hd: '머리가 통째로 먹었다!', ll: '왼발로 밟았다!', rl: '오른발로 밟았다!' }[p.k]; mt = 1.6; Snd.play('alert'); A.shake(12); if (life <= 0) return A.lose(); }
        }
      }
    },
    draw() {
      BG.food(t, 1); poly([[-10, 268], [410, 268], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD, close: true }); person('chair', 66, 196, .72, mt > 0 ? 'shock' : 'smile', { len: 100, look: 1 }); person('choi', 336, 196, .72, 'hold', { len: 100, look: -1 });
      poly([[-10, 262], [410, 262], [410, 290], [-10, 290]], { fill: WOOD }); circ(200, 226, 62, 26, { fill: '#fff' }); for (let i = 0; i < 9; i++) curve([[164 + i * 8, 226], [170 + i * 8, 200 + (i % 3) * 5], [180 + i * 6, 222]], { w: 7, c: '#d9485a' }); circ(200, 208, 11, 9, { fill: HL });
      const g = k => P.find(p => p.k === k); poly([[156, 482], [244, 482], [236, 596], [164, 596]], { fill: '#fff', close: true }); poly([[186, 482], [200, 528], [214, 482]], { c: RED }); rect(189, 528, 22, 28, { fill: '#fff' });
      for (const p of P) { const h = home[p.k]; if (!p.in) { ctx.setLineDash([7, 7]); circ(h[0], h[1], p.k === 'hd' ? 34 : 24, p.k === 'hd' ? 34 : 24, { c: RED, w: 4 }); ctx.setLineDash([]); } }
      for (const k of ['ll', 'rl', 'la', 'ra', 'hd']) {
        const p = g(k), sd = k[0] === 'l' ? -1 : 1, wig = Math.sin(p.t * 9) * (p.in ? 0 : 12);
        if (k === 'hd') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.in ? 0 : Math.sin(p.t * 1.8) * .6); person('me', 0, 0, 1, p.in ? 'panic' : p.id != null ? 'cry' : 'smile', { len: 0 }); ctx.restore(); }
        else if (k[1] === 'a') { if (p.in) { noodle([[200 + sd * 40, 494], [p.x + sd * 8, p.y + 10], [p.x + sd * 6, p.y + 44]], 16); hand(p.x + sd * 6, p.y + 46, 13); } else { noodle([[p.x, p.y + 46], [p.x + wig, p.y + 22], [p.x, p.y]], 17); bigHand(p.x, p.y - 8, wig * .02, .8); } }
        else { const hop = !p.in && p.id == null && p.t % 1 < .4 ? Math.sin(p.t % 1 / .4 * Math.PI) * 26 : 0; noodle([[p.x, p.y - 34 - hop], [p.x + (p.in ? 0 : 5), p.y + 6 - hop], [p.x, p.y + 26 - hop]], 19, '#c3b1e6'); shoe(p.x, p.y + 32 - hop); }
      }
      for (const p of P) if (p.id != null) { const h = home[p.k]; ctx.setLineDash([4, 12]); line(p.x, p.y, h[0], h[1], { c: '#3d9ac0', w: 5, j: 0 }); ctx.setLineDash([]); circ(h[0], h[1], 34, 34, { c: '#3d9ac0', w: 5 }); }
      clockBar(1 - pt / D); lives(life); txt(`${ph + 1}/3단계`, 46, 124, 22, { out: '#fff' }); if (mt > 0) txt(msg, 200, 344, 33, { out: '#fff', c: RED }); note(t < 5 ? '도망가는 몸을 끌어다 점선에 끼우기' : '사장님이 보고 있다. 제자리로!', 686);
    },
    down(x, y, i) { let b = null, bd = 58; for (const p of P) if (!p.in && p.id == null) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; b = p; } } if (b) { b.id = i; b.ox = b.x - x; b.oy = b.y - y; b.tx = b.x; b.ty = b.y; Snd.play('pop'); } },
    move(x, y, i) { for (const p of P) if (p.id === i) { p.tx = clamp(x + p.ox, 20, 380); p.ty = clamp(y + p.oy, 180, 670); } }, up(i) { for (const p of P) if (p.id === i) p.id = null; },
    get dbg() { return { P, home, ph }; },
  };
}
