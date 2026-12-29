'use strict';
/* 몸을 직접 끌어서 조종하는 미션들. down/move/up은 (x, y, 포인터id) */
const noodle = (p, w = 15, c = '#fff') => { curve(p, { w: w + 5, j: .5 }); curve(p, { w, c, j: .5 }); };
const hand = (x, y, r = 12) => circ(x, y, r, r, { fill: SKIN });
const shoe = (x, y) => curve([[x - 13, y - 8], [x + 8, y - 9], [x + 19, y + 3], [x + 14, y + 9], [x - 13, y + 9]], { fill: INK, close: true });

/* 1. 머리 위에 가발을 얹고 균형 잡기 */
function mBalance(A) {
  const T = 20; let t = 0, x = 200, tx = 200, v = 0, th = .05, om = 0, L = 208, grab = null, kd = 0, jk = 0, jt = 0, next = 4, warn = 0, dir = 1, fall = 0, max = 0, say = '', st = 0;
  const items = ['wig'], add = (k, s) => { items.push(k); om += pick([-1, 1]) * 22; say = s; st = 2; Snd.play('pop'); };
  const at = [[7, 'bag', '총각, 이것 좀 이고 있어 봐'], [14, 'pigeon', '구구. (앉았다)']];
  return {
    update(dt) {
      t += dt; st -= dt;
      if (kd) tx = clamp(tx + kd * 430 * dt, 66, 334);
      const want = clamp((tx - x) * 14, -620, 620); v += (want - v) * Math.min(1, dt * 20); x += v * dt;
      if (at.length && t > at[0][0]) { const q = at.shift(); add(q[1], q[2]); }
      next -= dt; if (next < .9 && !warn) { warn = 1; dir = pick([-1, 1]); Snd.play('hm'); }
      if (next <= 0) { jt = .45; warn = 0; next = rand(3.4, 4.8); A.shake(7); Snd.play('whoosh'); }
      jt -= dt; jk = jt > 0 ? dir * 2 : 0;
      // 짐의 무게중심(L)은 발에서 벗어난 만큼 더 빨리 넘어간다. 발을 짐 밑으로 옮기면 선다.
      om += ((.6 + items.length * .42) * A.ease * (L - x) + jk * 45 * A.ease) * dt; om *= Math.exp(-1.5 * dt); L += om * dt; th = clamp((L - x) / 150, -1.2, 1.2);
      max = Math.max(max, Math.abs(th));
      if (Math.abs(th) > 1.1) { Snd.play('bad'); fall = .001; A.lose('drop'); } else if (t >= T) A.win(Math.round(100 - Math.max(0, max - .45) * 85));
    },
    draw() {
      BG.subway(t); if (fall) fall += .03;
      person('gran', 48, 470, .85, st > 0 && items.length === 2 ? 'smile' : Math.abs(th) > .6 ? 'shock' : 'flat', { look: 1 }); person('choi', 352, 462, .85, Math.abs(th) > .5 ? 'panic' : 'sleep', { look: -1 });
      const by = 470, lean = clamp(v * .0009, -.3, .3), hx = x + lean * 60;
      for (const d of [-1, 1]) { noodle([[x + d * 16, by + 104], [x + d * 26 - v * .05, by + 146], [x + d * 24, by + 196]], 17, '#aab6e6'); shoe(x + d * 24, by + 200); }
      person('me', hx, by, 1.05, Math.abs(th) > .62 ? 'panic' : Math.abs(th) > .32 ? 'hold' : 'flat', { len: 108, rot: lean, look: Math.sign(th) });
      const f = Math.abs(th) > .45 ? 1 : 0; for (const d of [-1, 1]) { const ey = by + 62 - f * (30 + Math.sin(t * 20 + d) * 28), ex = x + d * (92 + f * 10); noodle([[x + d * 46, by + 62], [x + d * 72, by + 92 - f * 30], [ex, ey]], 15); hand(ex, ey); }
      let px = hx, py = by - 50;
      items.forEach((k, i) => {
        const an = th * (.75 + i * .3), h = [30, 48, 34][i], n = fall ? fall * (i + 1) : 0, ox = Math.sign(th) * n * 130, oy = n * n * 190 - n * 60;
        const cx = px + Math.sin(an) * h * .6, cy = py - Math.cos(an) * h * .6; ctx.save(); ctx.translate(cx + ox, cy + oy); ctx.rotate(an + n * Math.sign(th) * 2);
        if (k === 'wig') wig(0, 0, .95, { eyes: Math.abs(th) > .5 ? 'open' : 'happy', look: Math.sign(th) });
        if (k === 'bag') { curve([[-40, 24], [-46, 0], [-22, -20], [22, -20], [46, 0], [40, 24]], { fill: PINK, close: true }); poly([[-6, -18], [-24, -36], [0, -24], [24, -36], [6, -18]], { fill: PINK, close: true }); for (const q of [-20, 4, 24]) circ(q, 6, 4, 4, { fill: '#fff', w: 1.5 }); }
        if (k === 'pigeon') pigeon(0, 0, Math.abs(th) > .5 ? t : 0);
        ctx.restore(); px += Math.sin(an) * h * 1.25; py -= Math.cos(an) * h * 1.25;
      });
      clockBar(1 - t / T); txt(`회사까지 ${Math.max(1, Math.ceil((T - t) / 4))}정거장`, 322, 84, 18);
      if (warn) bubble(dir > 0 ? '덜컹! 오른쪽으로 쏠림 →' : '← 왼쪽으로 쏠림! 덜컹', 200, 142, 300, 200, 168, { fill: HL, size: 24 });
      else if (st > 0) bubble(say, items.length === 2 ? 180 : 200, 142, 320, items.length === 2 ? 60 : px, items.length === 2 ? 400 : 190, { size: 24 });
      if (t < 3.6 && !warn) { txt('쓰러지는 쪽으로 몸을 끌어가기', 200, 226, 26, { out: HL }); }
    },
    down(px) { grab = px - tx; }, move(px) { if (grab != null) tx = clamp(px - grab, 66, 334); }, up() { grab = null; }, arrow(d) { kd = d; },
    get dbg() { return { th, om, x, L, aim(q) { tx = clamp(q, 66, 334); } }; },
  };
}

/* 4. 자기 얼굴을 손으로 잡아당겨 정색하기 */
const PUNS = ['빈 자리가 많습니다', '뿌리부터 튼튼해야', '머리를 맞대고!', '윤기가 흐르는 실적', '한 올 한 올 정성껏', '저는 숨기는 게 없습니다', '제 세 가닥 원칙은…', '미래는 반짝반짝'];
function mPoker(A) {
  const T = 30, h = [{ x: 142, y: 412, e: 1 }, { x: 258, y: 412, e: 1 }, { x: 142, y: 506 }, { x: 258, y: 506 }].map((q, i) => ({ ...q, d: .35 + i * .1, id: null, r: 1 }));
  let t = 0, life = 3, st = 'talk', s = 0, d = 3.2, n = 0, zap = 0; const go = (a, b) => { st = a; s = 0; d = b; };
  const face4 = () => Math.max(...h.map(q => q.d)), LIM = .6;
  return {
    update(dt) {
      t += dt; s += dt; zap -= dt;
      for (const q of h) if (q.id == null) q.d = Math.min(1, q.d + (.1 + t * .0033) * q.r * A.ease * dt * (st === 'talk' && s < .7 && n ? 2.2 : 1));
      if (s > d) {
        if (st === 'talk') { go('warn', Math.max(.95, 1.5 - n * .07) / A.ease); Snd.play('hm'); }
        else if (st === 'warn') go('look', 1);
        else { n++; h.forEach(q => q.r = rand(.7, 1.5)); go('talk', rand(1.5, 2.3)); Snd.play('giggle'); }
      }
      if (st === 'look' && s > .12 && face4() > LIM) { life--; A.shake(9); Snd.play('alert'); if (life <= 0) return A.lose('laugh'); go('caught', 1.2); }
      if (t >= T && life > 0) A.win([0, 50, 75, 100][life]);
    },
    draw() {
      BG.hall(t, 1); const see = st === 'look' || st === 'caught';
      person('chair', 200, 232, .95, st === 'caught' ? 'angry' : see ? 'flat' : st === 'warn' ? 'panic' : 'smug', { len: 80, look: see ? 0 : Math.sin(t * 3) }); rect(142, 276, 116, 60, { fill: '#c98f58' });
      if (n > 3) pigeon(206, 180, 0);
      bubble(st === 'caught' ? '웃었나? 웃었지?!' : st === 'look' ? '……' : st === 'warn' ? '거기 신입, 표정이 왜…' : PUNS[n % 8], 200, 136, 320, 200, 176, { size: 27, fill: st === 'talk' ? '#fff' : HL });
      person('me', 200, 456, 3.15, 'none', { len: 100 });
      h.forEach((q, i) => {
        const sd = i % 2 ? 1 : -1, bad = q.d > LIM;
        if (q.e) {
          const o = 24 * (1 - q.d); circ(q.x, 442, 24, 13, { fill: PINK, w: 0 });
          if (q.d > .72) curve([[q.x - 26, q.y + 6], [q.x, q.y - 20], [q.x + 26, q.y + 6]], { w: 7 });
          else { circ(q.x, q.y, 25, Math.max(5, o + 3), { fill: '#fff', w: 4 }); circ(q.x, q.y, 7, Math.min(7, o + 2), { fill: INK }); }
          curve([[q.x - 24, q.y - 34 - q.d * 10], [q.x, q.y - 42 - q.d * 14], [q.x + 24, q.y - 34 - q.d * 10]], { w: 6 });
        }
        const hy = q.e ? q.y + (q.d - .3) * 30 : 520 - q.d * 62, hx = q.e ? q.x : q.x + sd * (q.d * 26 - 6); q.hx = hx; q.hy = hy;
      });
      const [, , l, r] = h, av = (l.d + r.d) / 2, m = 520 + av * 24, up = av > .5 ? 520 - av * 12 : m - 2;
      curve([[l.hx, l.hy], [l.hx + 22, (l.hy + m) / 2 + 9], [200, m], [r.hx - 22, (r.hy + m) / 2 + 9], [r.hx, r.hy], ...(av > .5 ? [[200, up]] : [])], { w: 6, close: av > .5, fill: av > .5 ? '#fff' : null });
      if (av > .62) for (let k = -2; k < 3; k++) line(200 + k * 20, up + 5, 200 + k * 20, m - 5, { w: 2 });
      for (const q of h) { const b = q.d > LIM; circ(q.hx, q.hy, 17, 17, { w: 3, c: b ? RED : '#4d9c4a', fill: q.id != null ? HL : null }); if (b) { const dn = q.e ? -1 : 1; poly([[q.hx - 9, q.hy + dn * 25], [q.hx, q.hy + dn * 36], [q.hx + 9, q.hy + dn * 25]], { c: RED, w: 5 }); } if (q.id != null) { hand(q.hx + 14, q.hy + 12, 15); hand(q.hx - 12, q.hy + 14, 9); } }
      clockBar(1 - t / T); lives(life);
      txt(t < 5 ? '눈은 위로, 입꼬리는 아래로 끌기!' : face4() > LIM ? '새어 나온다…' : '완벽한 정색', 200, 632, 27, { out: HL, c: face4() > LIM && t >= 5 ? RED : INK });
    },
    down(x, y, id) { let b = null, bd = 62; for (const q of h) { const k = Math.hypot(x - (q.hx ?? q.x), y - (q.hy ?? q.y)); if (k < bd && q.id == null) { bd = k; b = q; } } if (b) { b.id = id; b.sy = y; b.sd = b.d; Snd.play('ouch'); } },
    move(x, y, id) { for (const q of h) if (q.id === id) q.d = clamp(q.sd + (y - q.sy) / 62 * (q.e ? 1 : -1), 0, 1); },
    up(id) { for (const q of h) if (q.id === id) q.id = null; },
    get dbg() { return { h, st }; },
  };
}

/* 5. 따로 노는 부장님의 두 눈을 피해 팔 뻗기 */
function mGaze(A) {
  const T = 45, home = [84, 566], goal = [306, 392], EYE = [[166, 226], [234, 226]]; let t = 0, hx = home[0], hy = home[1], tx = hx, ty = hy, off = null, got = false, life = 3, hot = 0, hurt = 0, ph = 0, nap = 0, nt = 4.5, q = [];
  const ang = (i, p = ph) => i ? .1 + .52 * Math.sin(p * .83 + 2) + .26 * Math.sin(p * 1.9) : -.1 + .52 * Math.sin(p * 1.02) + .26 * Math.sin(p * 1.7 + 1), WD = .105;
  const seen = (x, y, p = ph) => nap <= 0 && EYE.some((e, i) => y > 330 && Math.abs(Math.atan2(x - e[0], y - e[1]) - ang(i, p)) < WD + 9 / Math.hypot(x - e[0], y - e[1]));
  return {
    update(dt) {
      t += dt; hurt -= dt; nap -= dt; nt -= dt; ph += dt * (got ? 1.3 : 1) * A.ease;
      if (nt <= 0) { nap = 1.1 / A.ease; nt = rand(5, 7); }
      if (hurt <= 0) { const dx = tx - hx, dy = ty - hy, D = Math.hypot(dx, dy), m = Math.min(D, 430 * dt); if (D > 1) { hx += dx / D * m; hy += dy / D * m; } }
      const safe = Math.hypot(hx - home[0], hy - home[1]) < 40;
      if (hurt <= 0 && !safe && seen(hx, hy)) { hot += dt; if (hot > .15) { life--; hurt = 1.3; hot = 0; got = false; off = null; Snd.play('alert'); A.shake(10); if (life <= 0) return A.lose(); } } else hot = Math.max(0, hot - dt);
      if (hurt > 0) { hx = lerp(hx, home[0], .14); hy = lerp(hy, home[1], .14); tx = hx; ty = hy; }
      if (!got && hurt <= 0 && Math.hypot(hx - goal[0], hy - goal[1]) < 26) { got = true; Snd.play('pop'); A.say('집었다! 이제 입으로!'); }
      if (got && safe) return A.win([0, 50, 75, 100][life]);
      if (t > T) A.lose('late');
    },
    draw() {
      BG.food(t, 1); poly([[-10, 330], [410, 330], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD, close: true });
      person('park', 200, 232, 1.45, 'none', { len: 68 }); poly([[-10, 332], [410, 332]]);
      const cut = (x, y) => { curve([[x - 26, y + 9], [x - 22, y - 13], [x, y - 17], [x + 25, y - 11], [x + 27, y + 10], [x, y + 15]], { fill: '#d98b3a', close: true }); line(x - 12, y - 4, x - 6, y - 7); };
      circ(goal[0], goal[1] + 6, 62, 32, { fill: '#fff' }); if (!got) cut(...goal);
      circ(64, 396, 38, 24, { fill: '#fff' }); circ(64, 394, 28, 15, { fill: '#e8705f' }); rect(180, 470, 36, 46, { fill: '#d8f0ff' }); circ(322, 540, 40, 26, { fill: '#fff' }); circ(322, 536, 30, 17, { fill: '#c9b27a' });
      EYE.forEach((e, i) => {
        const a = ang(i), z = nap > 0; if (!z) { ctx.globalAlpha = .5; const L = 560; ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[0] + Math.sin(a - WD) * L, e[1] + Math.cos(a - WD) * L); ctx.lineTo(e[0] + Math.sin(a + WD) * L, e[1] + Math.cos(a + WD) * L); ctx.fillStyle = hurt > 0 ? RED : HL; ctx.fill(); ctx.globalAlpha = 1; }
        circ(e[0], e[1], 23, z ? 3 : 24, { fill: '#fff', w: 4 }); if (!z) circ(e[0] + Math.sin(a) * 13, e[1] + Math.cos(a) * 12, 8, 8, { fill: INK });
      });
      line(188, 226, 212, 226, { w: 4 }); curve(hurt > 0 ? [[180, 272], [200, 260], [220, 272]] : [[184, 264], [200, 270], [216, 264]], { w: 5 });
      if (hurt > 0) bubble('자네 팔이 왜 거기 있나?', 200, 142, 320, 200, 172, { size: 26, fill: '#ffd3dd' }); else if (nap > 0) bubble('눈이 뻑뻑하네… (감음)', 200, 142, 320, 200, 172, { size: 25, fill: HL }); else bubble('라떼는 말이야, 양쪽 눈으로 두 배 일했어', 200, 142, 340, 200, 172, { size: 20 });
      person('me', 62, 602, 1, got ? 'smile' : hurt > 0 ? 'shock' : 'hold', { look: 1 });
      const k = Math.hypot(hx - 104, hy - 670), w = Math.sin(t * 5) * 14; noodle([[104, 672], [lerp(104, hx, .3) + 26 + w, lerp(672, hy, .2)], [lerp(104, hx, .66) - 16 - w, lerp(672, hy, .66) + Math.min(50, k * .12)], [hx + 4, hy + 26]], 17);
      if (got) cut(hx, hy - 4); line(hx - 2, hy + 26, hx - 10, hy - 8, { w: 5 }); line(hx + 10, hy + 26, hx + 7, hy - 8, { w: 5 }); hand(hx + 4, hy + 26, 14);
      if (off == null && hurt <= 0) { ctx.globalAlpha = .5 + Math.sin(t * 6) * .4; circ(hx, hy + 14, 34, 34, { c: RED, w: 4 }); ctx.globalAlpha = 1; if (t < 5) txt('손을 잡고 끌기', clamp(hx + 100, 90, 310), hy + 66, 25, { out: HL }); }
      clockBar(1 - t / T); lives(life);
    },
    down(x, y) { if (hurt <= 0 && Math.hypot(x - hx, y - hy - 12) < 75) off = [hx - x, hy - y]; }, move(x, y) { if (off) { tx = clamp(x + off[0], 20, 380); ty = clamp(y + off[1], 350, 650); } }, up() { off = null; tx = hx; ty = hy; },
    get dbg() { return { hx, hy, ph, got, seen, home, goal, hurt, nap, rate: (got ? 1.3 : 1) * A.ease, aim(x, y) { tx = x; ty = y; } }; },
  };
}

/* 7. 천근만근 머리를 붙잡고 끄덕끄덕, 도리도리 */
const ASK = [['자네도 그렇게 생각하지?', 1], ['혹시 지금 졸고 있나?', 0], ['내 농담 재밌지?', 1], ['설마 퇴사하고 싶나?', 0], ['이 보고서, 자네가 썼지?', 1]];
function mHead(A) {
  const T = 34, UP = 366, DESK = 540; let t = 0, x = 200, y = UP, vx = 0, vy = 0, id = null, ox = 0, oy = 0, tx = 0, ty = 0, grip = 0, life = 3, wake = 1.2, qi = 0, q = null, rep = '', rt = 0, slip = 0, ax = null;
  const track = () => ({ lo: 0, hi: 0, dir: 0, n: 0, e: 0 }); let mx = track(), my = track();
  const turn = (m, v) => { if (!m.dir) { m.e = m.e || v; if (Math.abs(v - m.e) > 26) { m.dir = Math.sign(v - m.e); m.e = v; } } else if ((v - m.e) * m.dir > 0) m.e = v; else if (Math.abs(v - m.e) > 26) { m.dir *= -1; m.e = v; m.n++; Snd.play('tap'); } };
  const hurt = s => { life--; rep = s; rt = 1.4; Snd.play('bonk'); A.shake(12); if (life <= 0) A.lose(s === '쿵!' ? 'sleep' : 'quiz'); };
  return {
    update(dt) {
      t += dt; rt -= dt; wake -= dt; slip -= dt;
      if (!q && qi < 5 && t > 4 + qi * 5.9) { q = { s: ASK[qi][0], nod: ASK[qi][1], t: 0 }; qi++; mx = track(); my = track(); Snd.play('alert'); }
      if (q) { q.t += dt; const g = my.n >= 3, z = mx.n >= 3; if (g || z) { const ok = g === !!q.nod && g !== z; q = null; if (ok) { rep = g ? '그럼 그럼!' : '그렇지, 아니겠지.'; rt = 1.3; Snd.play('star'); } else hurt(g ? '…끄덕였다고?' : '…싫다고?'); } else if (q.t > 5.4 / A.ease) { q = null; hurt('왜 대답이 없나?'); } if (life <= 0) return; }
      if (id != null) {
        grip += dt; const k = Math.min(1, dt * 17); x += (tx - x) * k; y += (ty - y) * k; vx = vy = 0; if (q) { turn(mx, x); turn(my, y); }
        if (grip > (q ? 3.4 : 1.15)) { id = null; slip = .6; vy = 40; Snd.play('whoosh'); }
      } else if (wake <= 0) {
        vy += (95 + t * 8) * (q ? .55 : 1) * A.ease * dt; vx += ((200 - x) * 3 + Math.sin(t * 2.1) * 90) * dt; vx *= Math.exp(-dt); x += vx * dt; y += vy * dt;
      } else { x = lerp(x, 200, .12); y = lerp(y, UP, .12); }
      if (y > DESK - 48) { y = DESK - 48; vy = 0; wake = 1; id = null; hurt('쿵!'); if (life <= 0) return; }
      if (t >= T && life > 0) A.win([0, 50, 75, 100][life]);
    },
    draw() {
      BG.meet(t); person('choi', 52, 296, .72, 'sleep', { len: 150 }); person('lee', 348, 296, .72, rt > 0 ? 'shock' : 'flat', { len: 150 }); person('park', 200, 248, .8, q ? 'angry' : 'smug', { len: 170 });
      poly([[-10, 462], [70, 400], [330, 400], [410, 462], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD });
      const s = clamp((y - UP) / (DESK - UP), 0, 1);
      poly([[150, 606], [250, 606], [292, 640], [296, Y1 + 20], [104, Y1 + 20], [108, 640]], { fill: '#fff', close: true });
      noodle([[200, 616], [200 + (x - 200) * .1, 580], [lerp(200, x, .7), lerp(600, y, .5) + 10], [x, y + 46]], 30, SKIN);
      person('me', x, y, 1.75, id != null ? 'shock' : wake > 0 && t > 1.5 ? 'panic' : s > .35 ? 'sleep' : 'hold', { len: 0, rot: clamp((x - 200) * .006, -.6, .6) + (id == null ? s * .3 : 0) });
      if (id != null) { const g = grip > (q ? 2.7 : .75) ? J(5) : 0; for (const d of [-1, 1]) { noodle([[200 + d * 86, 650], [x + d * 128, (y + 650) / 2], [x + d * 66 + g, y + 12]], 17); hand(x + d * 62 + g, y + 8, 17); } }
      if (rt > 0) bubble(rep, 200, 136, 300, 200, 200, { size: 30, fill: rep === '쿵!' || /^…|왜/.test(rep) ? '#ffd3dd' : '#fff' });
      else if (q) { bubble(q.s, 200, 136, 330, 200, 200, { size: 28, fill: HL }); const n = q.nod ? my.n : mx.n; txt(qi < 3 ? (q.nod ? '머리를 잡고 끄덕끄덕 ↕' : '머리를 잡고 도리도리 ↔') : '고개로 대답!', 200, 654, 27, { out: HL }); for (let i = 0; i < 3; i++) circ(170 + i * 30, 684, 9, 9, { fill: i < n ? RED : '#fff' }); }
      else bubble(['그래서 이 숫자가 말이지…', '두 시간만 더 하면…', '자, 47쪽을 펴고…'][Math.floor(t / 4) % 3], 200, 136, 300, 200, 200, { size: 23 });
      if (slip > 0) txt('미끄덩!', x, y - 96, 36, { out: '#fff', c: RED }); else if (s > .3 && id == null) txt('Zzz', x + 82, y - 60, 32, { out: '#fff' });
      if (t < 4) txt('떨어지는 머리를 잡아 올리기', 200, 654, 27, { out: HL });
      clockBar(1 - t / T); lives(life);
    },
    down(px, py, i) { if (id == null && wake < .6 && Math.hypot(px - x, py - y) < 100) { id = i; grip = 0; ox = x - px; oy = y - py; tx = x; ty = y; } }, move(px, py, i) { if (i === id) { tx = clamp(px + ox, 90, 310); ty = clamp(py + oy, 310, 480); } }, up(i) { if (i === id) id = null; },
    get dbg() { return { x, y, vy, q, id, wake, aim(a, b) { tx = a; ty = b; } }; },
  };
}

/* 8. 팔다리를 끌어서 물건 흉내 내기 */
const POSE = [['옷걸이', [-98, -78], [98, -78], [-16, 160], [16, 160]], ['화분', [-62, -140], [84, -122], [-30, 112], [30, 112]], ['세 시를 가리키는 시계', [-4, -156], [118, -28], [-46, 134], [46, 134]], ['초대 회장 동상', [-52, 26], [104, -138], [-40, 156], [58, 142]], ['사슴 머리 장식', [-80, -152], [80, -152], [-92, 74], [92, 74]], ['학 그림', [-136, -64], [136, -64], [0, 168], [62, 50]]];
function mPose(A) {
  const C = [200, 412], ROOT = [[-34, -34], [34, -34], [-17, 48], [17, 48]], REST = [[-74, 44], [74, 44], [-32, 152], [32, 152]], p = REST.map(a => ({ x: a[0], y: a[1], id: null }));
  let t = 0, n = 0, life = 3, st = 'pose', s = 0, lock = 0, d = 8.5 / A.ease, bad = [];
  const off = i => Math.hypot(p[i].x - POSE[n][i + 1][0], p[i].y - POSE[n][i + 1][1]), TOL = 34;
  return {
    update(dt) {
      t += dt; s += dt;
      p.forEach((q, i) => { if (q.id == null && st === 'pose') q.y += (REST[i][1] - q.y > 0 ? 5 : 0) * dt; });
      if (st === 'pose') {
        const ok = [0, 1, 2, 3].every(i => off(i) < TOL); lock = ok ? lock + dt : 0;
        if (s > d || lock > .45) { bad = [0, 1, 2, 3].filter(i => off(i) >= TOL); st = 'look'; s = 0; p.forEach(q => q.id = null); if (bad.length) { life--; Snd.play('alert'); A.shake(10); if (life <= 0) A.lose(); } else Snd.play('star'); }
      } else if (s > (bad.length ? 1.7 : 1.15)) { if (n === 5) return A.win([0, 50, 75, 100][life]); n++; st = 'pose'; s = 0; lock = 0; d = (8 - n * .62) / A.ease; Snd.play('hm'); }
    },
    draw() {
      BG.hallway(t, n * 60); const P = POSE[n], X = i => C[0] + p[i].x, Y = i => C[1] + p[i].y, look = st === 'look';
      person('sec', 336, 236, .8, look ? (bad.length ? 'angry' : 'flat') : 'smug', { len: 70, look: look ? -1 : 1 }); rect(286, 284, 124, 52, { fill: WOOD });
      if (n === 0) { line(200, 250, 200, 590, { w: 9, c: '#b98a58' }); }
      if (n === 2) { circ(200, 392, 158, 158, { fill: '#fff', w: 6 }); for (const [a, q] of [['12', 0], ['3', 1], ['6', 2], ['9', 3]]) txt(a, 200 + Math.sin(q * TAU / 4) * 138, 392 - Math.cos(q * TAU / 4) * 138, 30, { big: 1 }); }
      if (n === 3) { rect(120, 566, 170, 60, { fill: GRAY }); txt('초대 회장', 205, 598, 25, { big: 1 }); }
      if (n === 4) circ(200, 410, 110, 126, { fill: WOOD, w: 5 });
      if (n === 5) { rect(44, 224, 312, 376, { fill: '#fffbe8', w: 6 }); circ(286, 280, 26, 26, { fill: RED, w: 0 }); }
      const mid = (i, hx, hy) => { const r = ROOT[i], sd = i % 2 ? 1 : -1, L = Math.hypot(hx - r[0], hy - r[1]), sag = Math.max(0, 130 - L) * .4; return [[C[0] + r[0], C[1] + r[1]], [C[0] + (r[0] + hx) / 2 + sd * sag + (st === 'pose' ? Math.sin(t * 7 + i) * 3 : 0), C[1] + (r[1] + hy) / 2 + 10], [C[0] + hx, C[1] + hy]]; };
      if (!look) for (let i = 0; i < 4; i++) { const g = P[i + 1], ok = off(i) < TOL; ctx.globalAlpha = .55; curve(mid(i, ...g), { w: 20, c: ok ? '#8fd08a' : PINK }); ctx.globalAlpha = 1; circ(C[0] + g[0], C[1] + g[1], 25, 25, { w: 4, c: ok ? '#3f9140' : RED, fill: ok ? '#d9f5d4' : null }); }
      for (const i of [2, 3]) { noodle(mid(i, p[i].x, p[i].y), 17, '#aab6e6'); shoe(X(i), Y(i)); }
      person('me', C[0], C[1] - 92, .98, look ? (bad.length ? 'shock' : 'flat') : p.some(q => q.id != null) ? 'hold' : 'panic', { len: 0 });
      poly([[-18, -58], [18, -58], [42, -40], [28, 58], [-28, 58], [-42, -40]].map(a => [a[0] + C[0], a[1] + C[1]]), { fill: '#fff', close: true }); poly([[186, 356], [200, 398], [214, 356]], { c: RED }); rect(190, 398, 20, 26, { fill: '#fff' });
      for (const i of [0, 1]) { noodle(mid(i, p[i].x, p[i].y), 15); }
      if (n === 1) { for (const i of [0, 1]) for (const a of [-.8, 0, .8]) { ctx.save(); ctx.translate(X(i), Y(i)); ctx.rotate(a); curve([[0, 0], [-13, -26], [0, -50], [13, -26], [0, 0]], { fill: GREEN }); ctx.restore(); } poly([[142, 520], [258, 520], [240, 606], [160, 606]], { fill: '#f0906a', close: true }); }
      for (const i of [0, 1]) hand(X(i), Y(i), 14);
      if (n === 0) { const i = 1; poly([[X(i) - 26, Y(i) - 6], [X(i) + 26, Y(i) - 6], [X(i) + 17, Y(i) - 12], [X(i) + 13, Y(i) - 32], [X(i) - 13, Y(i) - 32], [X(i) - 17, Y(i) - 12]], { fill: '#8e9ad8', close: true }); poly([[X(0) - 20, Y(0)], [X(0) + 20, Y(0)], [X(0) + 25, Y(0) + 78], [X(0) - 25, Y(0) + 78]], { fill: '#d8cfb4', close: true }); }
      if (n === 4) for (const i of [0, 1]) for (const a of [-1, 0, 1]) line(X(i), Y(i), X(i) + a * 26, Y(i) - 32, { w: 6 });
      if (n === 5) for (const i of [0, 1]) for (let k = 0; k < 4; k++) line(lerp(C[0], X(i), .4 + k * .2), lerp(C[1] - 30, Y(i), .4 + k * .2), lerp(C[0], X(i), .4 + k * .2) + (i ? 8 : -8), lerp(C[1] - 30, Y(i), .4 + k * .2) + 46, { w: 5 });
      if (look) for (const i of bad) txt('?!', X(i), Y(i) - 30, 34, { big: 1, c: RED, out: '#fff' });
      bubble(look ? (bad.length ? '……사람이잖아?!' : pick3[n]) : `저기 ${P[0]} 있지 않았나?`, 176, 142, 330, 322, 200, { size: 26, fill: look && bad.length ? '#ffd3dd' : HL });
      clockBar(look ? 1 : 1 - s / d); lives(life); txt(n === 0 && !look ? '손과 발을 동그라미까지 끌기' : `변장 ${n + 1}/6`, 200, 660, 27, { out: HL });
    },
    down(x, y, id) { if (st !== 'pose') return; let b = null, bd = 58; p.forEach((q, i) => { const k = Math.hypot(x - C[0] - q.x, y - C[1] - q.y) + (off(i) < TOL ? 20 : 0); if (k < bd && q.id == null) { bd = k; b = q; } }); if (b) { b.id = id; b.ox = b.x - x; b.oy = b.y - y; Snd.play('pop'); } },
    move(x, y, id) { for (const q of p) if (q.id === id) { q.x = clamp(x + q.ox, -180, 180); q.y = clamp(y + q.oy, -190, 200); } }, up(id) { for (const q of p) if (q.id === id) q.id = null; },
    get dbg() { return { p, st, n, C, T: POSE[n] }; },
  };
}
const pick3 = ['옷걸이 맞네. 못생겼네.', '물 좀 줘야겠네.', '벌써 세 시네.', '초대 회장님, 살찌셨네.', '사슴이 나를 보네…', '학이… 넥타이를?'];
