'use strict';
/* 미션 10개. create(A)는 {update, draw, down, up}를 돌려준다.
   A.ease: 보통 1, 살살 모드 .72 / A.win(점수 0~100) / A.lose() / A.say(문구) / A.shake(세기) */
const NAME = { me: '나대리', chair: '회장님', park: '박 부장', choi: '최 과장', lee: '이 주임', sec: '비서', wig: '가발', gran: '할머니', mom: '엄마', n: '' };

function strip() { ctx.fillStyle = PAPER; ctx.fillRect(-5, 64, 410, 40); line(-5, 104, 405, 104, { w: 2 }); }
function lives(n, max = 3) {
  for (let i = 0; i < max; i++) {
    const x = 384 - (max - i) * 32 + 8;
    circ(x, 84, 12, 12, { fill: i < n ? SKIN : GRAY, w: 2.4 });
    if (i < n) { line(x - 5, 82, x - 4, 82); line(x + 4, 82, x + 5, 82); line(x - 4, 89, x + 4, 89, { w: 2 }); }
    else { line(x - 5, 79, x + 5, 89, { c: RED }); line(x + 5, 79, x - 5, 89, { c: RED }); }
  }
}
function clockBar(k) { strip(); rect(16, 76, 230, 16, { fill: '#fff' }); ctx.fillStyle = k < .25 ? RED : INK; ctx.fillRect(19, 79, 224 * clamp(k, 0, 1), 10); }

/* 1. 지하철: 두더지 잡기 */
function mSubway(A) {
  const cell = [], T = 25; let t = 0, wait = .5, life = 3, got = 0, flash = 0, note = '', noteT = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cell.push({ x: 74 + c * 126, y: 290 + r * 132, k: null });
  const hurt = s => { life--; flash = .3; note = s; noteT = 1.1; A.shake(8); Snd.play('bad'); if (life <= 0) A.lose(); };
  return {
    update(dt) {
      t += dt; flash -= dt; noteT -= dt; wait -= dt;
      for (const c of cell) if (c.k) {
        c.t += dt; if (c.hit) c.hit += dt;
        if (c.hit > .25 || c.t > c.d) { if (c.k === 'wig' && !c.hit) hurt('가발이 승객들과 눈인사했다!'); c.k = null; }
      }
      if (wait <= 0 && t < T - .8) {
        const f = cell.filter(c => !c.k), c = pick(f), p = t / T, r = Math.random();
        if (c) { c.k = r < .64 ? 'wig' : (t > 9 && r > .82) ? 'cat' : 'gran'; c.t = 0; c.hit = 0; c.d = lerp(1.5, .95, p) / A.ease; }
        wait = lerp(.85, .5, p) / A.ease;
      }
      if (t >= T && life > 0) A.win([0, 50, 75, 100][life]);
    },
    draw() {
      BG.subway(t);
      for (const c of cell) {
        if (c.k) {
          const up = Math.min(1, c.t / .13, (c.d - c.t) / .13), y = c.y + 34 - clamp(up, 0, 1) * 62 + (c.hit ? c.hit * 260 : 0);
          ctx.save(); ctx.beginPath(); ctx.rect(c.x - 64, c.y - 110, 128, 122); ctx.clip();
          if (c.k === 'wig') wig(c.x, y, .85, { eyes: c.hit ? 'happy' : 'open', look: Math.sin(c.t * 8), sy: c.hit ? .6 : 1 });
          else if (c.k === 'gran') person('gran', c.x, y + 4, .85, c.hit ? 'angry' : 'smile', { len: 60 });
          else cat(c.x, y + 8, .8);
          ctx.restore();
        }
        rect(c.x - 54, c.y + 10, 108, 58, { fill: '#6fb7a2' }); line(c.x, c.y + 14, c.x, c.y + 64, { w: 2 });
        if (c.hit) txt(c.k === 'wig' ? '쏙!' : c.k === 'cat' ? '야옹?!' : '어머머!', c.x, c.y - 48, 27, { out: '#fff', c: c.k === 'wig' ? INK : RED });
      }
      clockBar(1 - t / T); lives(life); txt(`집어넣은 횟수 ${got}`, 18, 122, 20, { al: 'left', out: '#fff' });
      if (noteT > 0) txt(note, 200, 226, 24, { out: '#fff', c: RED });
    },
    down(x, y) {
      let b = null, bd = 68; for (const c of cell) { const d = Math.hypot(x - c.x, y - c.y + 22); if (c.k && !c.hit && d < bd) { b = c; bd = d; } }
      if (!b) return; b.hit = .001;
      if (b.k === 'wig') { got++; Snd.play('bonk'); } else hurt(b.k === 'cat' ? '진짜 고양이였다!' : '할머니 머리를 눌렀다!');
    },
    get dbg() { return { cell }; },
  };
}

/* 2. 엘리베이터: 참다가 소음에 맞춰 방출 */
function mElev(A) {
  const T = 30; let t = 0, go = false, hold = false, gas = 30, sus = 0, peak = 0, ev = null, wait = 1.4, puff = [], fs = 0;
  const loud = () => ev && !ev.fake && ev.t > ev.pre && ev.t < ev.pre + ev.len;
  return {
    update(dt) {
      for (const p of puff) { p.t += dt; p.x += p.vx * dt; p.y -= 34 * dt; } puff = puff.filter(p => p.t < 1.1);
      if (!go) return; t += dt; fs -= dt;
      if (ev) {
        const was = loud(), pt = ev.t; ev.t += dt;
        if (pt < ev.pre && ev.t >= ev.pre && !ev.fake) Snd.play({ ding: 'ding', choo: 'choo', ring: 'ring' }[ev.k]);
        if (ev.t > ev.pre + ev.len) { ev = null; wait = rand(.9, 1.7) * (t > 18 ? .85 : 1); }
      } else if ((wait -= dt) <= 0) {
        const k = pick(['ding', 'choo', 'ring', 'choo']);
        ev = { k, t: 0, pre: .55, len: { ding: .95, choo: .8, ring: 1.15 }[k], fake: k === 'choo' && t > 8 && Math.random() < .35 };
        if (k === 'choo') Snd.play('ah');
      }
      if (hold) { gas += (13 + t * .28) * A.ease * dt; sus -= 5 * dt; }
      else {
        if (gas > 2) {
          if (fs <= 0) { Snd.play('fart'); fs = .19; puff.push({ x: 200 + rand(-20, 20), y: 560, vx: rand(-60, 60), t: 0 }); }
          if (!loud()) sus += 85 * A.ease * dt;
        }
        gas -= 78 * dt;
      }
      gas = Math.max(0, gas); sus = clamp(sus, 0, 100); peak = Math.max(peak, sus);
      if (gas >= 100) { Snd.play('boom'); A.shake(24); A.lose(); }
      else if (sus >= 100) A.lose();
      else if (t >= T) A.win(Math.round(100 - peak * .62));
    },
    draw() {
      BG.elev(t); const fl = Math.min(9, 1 + Math.floor(t / T * 8.99)), L = loud();
      rect(150, 116, 100, 42, { fill: INK }); txt(`▲ ${fl}층`, 200, 138, 26, { c: HL });
      const s = sus > 60 ? 'angry' : 'flat', fake = ev && ev.fake && ev.t > ev.pre, sn = ev && ev.k === 'choo';
      person('choi', 70, 300, .95, s, { look: sus > 30 ? 1 : 0, len: 420 }); person('lee', 142, 268, .85, ev && ev.k === 'ring' && L ? 'shock' : s, { look: sus > 30 ? 1 : 0, len: 450 });
      person('sec', 262, 268, .85, s, { look: sus > 30 ? -1 : 0, len: 450 });
      person('park', 332, 300, .95, sn && !fake ? (L ? 'shock' : 'hold') : s, { look: sus > 30 ? -1 : 0, len: 420, headRot: sn ? (L ? .4 : -.3 * Math.min(1, ev.t * 3)) : 0 });
      for (const p of puff) { ctx.globalAlpha = 1 - p.t / 1.1; circ(p.x, p.y, 16 + p.t * 24, 12 + p.t * 18, { fill: '#cfe39a', w: 2 }); ctx.globalAlpha = 1; }
      person('me', 200 + (hold && gas > 65 ? J(3) : 0), 420, 1.25, !hold && go ? 'smile' : gas > 70 ? 'panic' : 'hold');
      if (ev) {
        if (ev.k === 'ding' && L) txt('띵~ 동~!', 200, 194, 46, { big: 1, out: HL });
        if (ev.k === 'ding' && !L) txt('▲ 문 열림 임박', 200, 190, 25, { out: '#fff' });
        if (ev.k === 'choo') bubble(fake ? '…아니네' : L ? '에취이잇!!' : '에… 에…', 300, 194, 150, 326, 250, { size: L ? 31 : 24, fill: L ? HL : '#fff' });
        if (ev.k === 'ring') bubble(L ? '따르르릉~ 네 엄마!' : '(진동) 웅…', 130, 194, 200, 142, 226, { size: L ? 28 : 22, fill: L ? HL : '#fff' });
      }
      ctx.fillStyle = 'rgba(243,245,241,.93)'; ctx.fillRect(12, 596, 376, 76);
      bar(24, 636, 166, gas, '뱃속 압력', gas > 75 ? RED : '#9cc24b'); bar(210, 636, 166, sus, '주변의 의심', RED);
      clockBar(1 - t / T);
      if (!go) txt('화면을 꾹 눌러 참기 시작', 200, 540, 28, { out: HL });
      else if (!hold && !L && gas > 2) txt('들린다! 들려!', 200, 540, 32, { out: '#fff', c: RED });
    },
    down() { go = hold = true; }, up() { hold = false; }, get dbg() { return { gas, sus, loud: loud(), ev }; },
  };
}

/* 4. 웃음 참기 */
const PUNS = [['여러분, 요즘 회사에', '빈 자리가 많습니다'], ['우리는 기본', '뿌리부터 튼튼해야'], ['다 같이', '머리를 맞대고'], ['올해 실적은 아주', '윤기가 흐릅니다'], ['위기의 순간에도', '한 올 한 올 정성껏'], ['저는 직원들에게', '숨기는 게 없습니다'], ['제 남은 세 가닥,', '아니 세 가지 원칙'], ['미래는', '반짝반짝합니다']];
function mLaugh(A) {
  const T = 28; let t = 0, L = 10, P = 0, n = 0, pt = 0, sp = 0, peak = 0, pin = 0;
  const puns = PUNS.slice(0, 6).sort(() => Math.random() - .5); puns.splice(3, 0, PUNS[6]); puns.push(PUNS[7]);
  return {
    update(dt) {
      t += dt; pt += dt; pin -= dt;
      if (pt > 1.35 && !sp) { sp = 1; Snd.play('giggle'); }
      if (pt > 3.4) { pt = 0; sp = 0; n++; }
      const burst = pt > 1.35 && pt < 2.05;
      L += ((8.5 + t * .19) + (burst ? 36 : 0)) * A.ease * dt; P -= 20 * dt; L = Math.max(0, L); P = Math.max(0, P);
      peak = Math.max(peak, L, P);
      if (L >= 100) { Snd.play('giggle'); A.lose('laugh'); } else if (P >= 100) { Snd.play('ouch'); A.lose('ouch'); }
      else if (t >= T) A.win(Math.round(100 - Math.max(0, peak - 55) * 1.05));
    },
    draw() {
      BG.hall(t, 1); const u = puns[n % 8], b = pt > 1.35;
      person('chair', 200, 250, 1, b ? 'smug' : 'flat', { len: 90, rot: Math.sin(t * 2) * .05 });
      rect(140, 296, 120, 96, { fill: '#c98f58' }); line(222, 296, 214, 274);
      if (Math.sin(t * 3) > 0) for (let i = 0; i < 4; i++) { const a = -2.5 + i * .55; line(200 + Math.cos(a) * 50, 246 + Math.sin(a) * 50, 200 + Math.cos(a) * 68, 246 + Math.sin(a) * 68, { c: '#eab800', w: 4 }); }
      if (t > 12) pigeon(212, 194, 0);
      bubble(b ? u[1] : u[0] + '…', 200, 142, 320, 200, 184, { size: b ? 31 : 24, fill: b ? HL : '#fff' });
      for (const [x, k] of [[44, 'park'], [356, 'lee']]) person(k, x, 440, .85, L > 55 ? 'hold' : 'flat', { len: 420 });
      person('me', 200 + (L > 60 ? J(4) : 0), 478, 1.45, pin > 0 ? 'shock' : L > 70 ? 'smile' : L > 35 ? 'hold' : 'flat', { len: 300 });
      if (pin > 0) txt('꼬집!', 318, 560, 34, { out: HL, c: RED, rot: -.15 });
      ctx.fillStyle = 'rgba(243,245,241,.93)'; ctx.fillRect(12, 596, 376, 76);
      bar(24, 636, 166, L, '웃음', L > 70 ? RED : PINK); bar(210, 636, 166, P, '비명', P > 70 ? RED : '#ff9f43'); clockBar(1 - t / T);
    },
    down() { L = Math.max(0, L - 15); P += 15; pin = .16; Snd.play('ouch'); },
    get dbg() { return { L, P }; },
  };
}

/* 5. 마지막 돈가스 */
function mCutlet(A) {
  const T = 42; let t = 0, p = 0, back = false, hold = false, life = 3, st = 'away', s = 0, d = 1.6, msg = 0;
  const set = (a, b) => { st = a; s = 0; d = b; };
  return {
    update(dt) {
      t += dt; s += dt; msg -= dt;
      if (s > d) {
        if (st === 'away') { set('warn', rand(.36, .52) / A.ease); Snd.play('hm'); }
        else if (st === 'warn') { if (t > 6 && Math.random() < .25) set('away', rand(.5, 1)); else set('look', rand(.8, 1.5)); }
        else set('away', rand(1, 2.3) - t * .008);
      }
      if (hold && !(st === 'caught')) p += .17 * dt;
      if (hold && st === 'look' && s > .16) {
        life--; msg = 1; p = Math.max(0, p - .35); hold = false; Snd.play('alert'); A.shake(9);
        if (life <= 0) return A.lose(); set('caught', 1.1);
      }
      if (p >= 1) { if (!back) { back = true; p = 0; Snd.play('pop'); } else return A.win([0, 50, 75, 100][life]); }
      if (t > T) A.lose('late');
    },
    draw() {
      BG.food(t, 1); const look = st === 'look' || st === 'caught';
      person('park', 200, 262, 1.5, st === 'caught' ? 'angry' : look ? 'flat' : st === 'warn' ? 'smug' : 'sleep', { len: 130, headRot: look ? 0 : st === 'warn' ? -.05 : .22 });
      if (st === 'warn') bubble('흠…?', 316, 176, 100, 262, 222, { size: 28, fill: HL });
      if (st === 'caught') bubble('방금 뭐 했나?', 200, 152, 260, 200, 196, { size: 30, fill: '#ffd3dd' });
      if (st === 'away') bubble('라떼는 말이야…', 302, 158, 140, 240, 214, { size: 21 });
      poly([[-10, 440], [410, 440], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD, close: true });
      circ(200, 470, 92, 30, { fill: '#fff' }); circ(200, 466, 70, 20, { w: 2 });
      const k = back ? 1 - p : p, x = lerp(60, 200, k), y = lerp(650, 462, k), piece = (px, py) => { curve([[px - 26, py + 9], [px - 22, py - 13], [px, py - 17], [px + 25, py - 11], [px + 27, py + 10], [px, py + 15]], { fill: '#d98b3a', close: true }); line(px - 12, py - 4, px - 6, py - 7); line(px + 6, py + 3, px + 13, py); };
      if (!back) piece(200, 458);
      person('me', 52, 640, .95, p > .7 && back ? 'smile' : hold ? 'hold' : 'flat', { look: 1 });
      if (back) piece(x, y - 6);
      line(x - 74 + 34, y + 66, x - 8, y, { w: 6 }); line(x - 56 + 34, y + 72, x + 6, y + 2, { w: 6 });
      txt(back ? '이제 입까지!' : '마지막 한 점까지', 270, 560, 25); rect(180, 580, 180, 18, { fill: '#fff' }); ctx.fillStyle = back ? '#d98b3a' : INK; ctx.fillRect(183, 583, 174 * p, 12);
      txt(hold ? '슬금슬금…' : '꾹 누르면 전진', 270, 622, 23); clockBar(1 - t / T); lives(life);
    },
    down() { if (st !== 'caught') hold = true; }, up() { hold = false; }, get dbg() { return { st, s }; },
  };
}

/* 7. 졸음 + 헛소리 */
const QUIZ = [
  ['나대리, 이번 분기 실적 어떻게 보나?', ['시너지 관점에서 봅니다', '두 눈으로 봅니다', '엄마가 보지 말랬어요']],
  ['그래서 해결책이 뭔가?', ['선순환 구조를 그리겠습니다', '일단 자고 생각하시죠', '가발이요']],
  ['그게 정확히 무슨 뜻이지?', ['방금 말씀하신 그 뜻입니다', '저도 그게 궁금합니다', 'ㅎㅎ']],
];
function mSleep(A) {
  const T = 30; let t = 0, c = .2, life = 3, qi = 0, q = null, okT = 0, reply = '', peak = 0;
  const wrong = s => { reply = s; okT = 1.3; q = null; life--; Snd.play('bad'); A.shake(8); if (life <= 0) A.lose('quiz'); };
  const box = i => [24, 452 + i * 62, 352, 52];
  return {
    update(dt) {
      t += dt; okT -= dt; c += (.17 + t * .0062) * A.ease * dt; peak = Math.max(peak, c);
      if (qi < 3 && t > 5 + qi * 8) { const o = QUIZ[qi++]; q = { s: o[0], t: 0, o: o[1].map((s, i) => ({ s, ok: !i })).sort(() => Math.random() - .5) }; Snd.play('alert'); }
      if (q) { q.t += dt; if (q.t > 7.2 / A.ease) wrong('…듣고 있나?'); }
      if (c >= 1) A.lose('sleep'); else if (t >= T && life > 0) A.win(life === 3 ? (peak < .8 ? 100 : 91) : life === 2 ? 70 : 50);
    },
    draw() {
      BG.meet(t); person('choi', 58, 300, .8, 'sleep', { len: 150 }); person('lee', 342, 300, .8, 'flat', { len: 150 }); person('park', 200, 268, 1.05, q ? 'angry' : 'smug', { len: 150 });
      poly([[-10, 470], [70, 402], [330, 402], [410, 470], [410, Y1 + 10], [-10, Y1 + 10]], { fill: WOOD });
      if (q) {
        bubble(q.s, 200, 178, 300, 200, 218, { size: 25, fill: HL });
        q.o.forEach((o, i) => { const b = box(i); rect(...b, { fill: '#fff' }); txt(o.s, 200, b[1] + 27, 25); });
        rect(24, 430, 352, 10, { fill: '#fff', w: 2 }); ctx.fillStyle = RED; ctx.fillRect(26, 432, 348 * (1 - q.t / (7.2 / A.ease)), 6);
      } else if (okT > 0) bubble(reply, 200, 178, 300, 200, 218, { size: 27 });
      else { bubble(pick2(['그러니까 말이지, 어쩌고', '저쩌고 해서 이 숫자가', '여기서 중요한 것은 바로'], t), 200, 178, 270, 200, 218, { size: 22 }); txt('화면을 연타해서 눈 뜨기!', 200, 540, 27, { out: HL }); }
      const k = clamp(c, 0, 1), up = Y0 + (430 - Y0) * k, lo = Y1 - (Y1 - 430) * k * k, f = '#f5cdb4';
      if (up > Y0 + 4) curve([[-30, Y0 - 40], [430, Y0 - 40], [440, up - 30], [310, up + 12], [200, up + 24], [90, up + 12], [-40, up - 30]], { fill: f, close: true, w: 5 });
      if (lo < Y1 - 4) curve([[-30, Y1 + 40], [430, Y1 + 40], [440, lo + 24], [200, lo - 16], [-40, lo + 24]], { fill: f, close: true, w: 5 });
      if (c > .12) for (let i = 0; i < 7; i++) line(80 + i * 40, up + 4, 74 + i * 42, up + 22, { w: 4 });
      clockBar(1 - t / T); lives(life); if (c > .7) txt('Zzz…', 320, 140, 40, { out: '#fff' });
    },
    down(x, y) {
      c = Math.max(0, c - .115); Snd.play('tap');
      if (q) q.o.some((o, i) => { const b = box(i); if (x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3]) { if (o.ok) { q = null; reply = pick(['오… 역시 젊은 피!', '바로 그거야!', '(다들 못 알아들었다)']); okT = 1.4; Snd.play('star'); } else wrong('…뭐라고?'); return true; } });
    },
    get dbg() { return { c, q, box }; },
  };
}
const pick2 = (a, t) => a[Math.floor(t / 2) % a.length];

/* 8. 변장 잠입 */
const DIS = { pot: '화분', hanger: '옷걸이', water: '정수기', photo: '초상화', deer: '사슴 머리', catp: '복고양이' };
function mSneak(A) {
  let t = 0, D = 0, life = 3, st = 'away', s = 0, d = 1.4, tgt = 'pot', held = null, hid = null, n = 0, off = 0, last = '';
  const set = () => D < 50 ? ['pot', 'hanger', 'water'] : ['photo', 'deer', 'catp']; let cur = set();
  const go = (a, b) => { st = a; s = 0; d = b; };
  return {
    update(dt) {
      t += dt; s += dt;
      if (s > d) {
        if (st === 'away') { cur = set(); let k; do k = pick(cur); while (k === last); last = tgt = k; n++; go('warn', Math.max(.74, 1.5 - n * .11) / A.ease); Snd.play('hm'); }
        else if (st === 'warn') go('look', rand(.8, 1.2)); else go('away', rand(1.3, 2.1));
      }
      if (st === 'look' && s > .08 && held !== tgt) { life--; Snd.play('alert'); A.shake(9); if (life <= 0) return A.lose(); go('caught', 1.2); }
      if (st !== 'caught' && !held) { D += 7.6 * dt; off += 90 * dt; }
      if (D >= 100) A.win([0, 50, 75, 100][life]);
    },
    draw() {
      BG.hallway(t, off); const see = st === 'look' || st === 'caught';
      rect(262, 330, 150, 90, { fill: WOOD }); person('sec', 326, 270, 1.05, st === 'caught' ? 'angry' : see ? 'flat' : 'sleep', { len: 58, look: see ? -1 : 0, headRot: st === 'warn' ? -.18 : 0 }); rect(250, 326, 160, 100, { fill: WOOD });
      const w = Math.sin(t * 12) * (held || st === 'caught' ? 0 : 5);
      if (held) disguise(held, 118, 428, 1.12); else person('me', 118, 380 + Math.abs(w), 1, st === 'caught' ? 'shock' : 'flat', { len: 130, rot: w * .012 });
      if (st === 'warn') bubble(`거기 ${DIS[tgt]} 있던 자린데?`, 214, 214, 300, 306, 240, { size: 27, fill: HL });
      if (st === 'look') bubble(`${DIS[tgt]} 맞네.`, 200, 214, 280, 306, 240, { size: 25 });
      if (st === 'caught') bubble('누구세요?!', 200, 214, 280, 306, 240, { size: 31, fill: '#ffd3dd' });
      strip(); txt('회장실까지', 14, 84, 20, { al: 'left' }); rect(102, 76, 170, 16, { fill: '#fff' }); ctx.fillStyle = INK; ctx.fillRect(105, 79, 164 * clamp(D / 100, 0, 1), 10);
      if (st === 'away' && n < 2) txt('손을 떼면 걷는다', 200, 515, 24, { out: '#fff' });
      cur.forEach((k, i) => { const x = 14 + i * 126; rect(x, 540, 120, 142, { fill: held === k ? HL : '#fff', w: held === k ? 5 : 3 }); disguise(k, x + 60, 604, .56, false); txt(`${DIS[k]}`, x + 60, 666, 22); });
      lives(life);
    },
    down(x, y, id) { if (y > 530) { held = cur[clamp(Math.floor((x - 11) / 126), 0, 2)]; hid = id; Snd.play('pop'); } },
    up(id) { if (id === hid) held = null; },
    key(i, v) { held = v ? cur[i] : held === cur[i] ? null : held; hid = null; if (v) Snd.play('pop'); },
    get dbg() { return { st, tgt, cur, held }; },
  };
}

/* 10. 가발 착륙 */
function mLand(A) {
  let t = 0, ph = 0, tries = 5, miss = 0, st = 'swing', w = null, wind = 0, wt = 0, ct = 0, bird = 0, note = '', nt = 0, steal = false;
  const px = 200, py = 130, R = 150, ang = () => Math.sin(t * [1.6, 1.75, 1.85][ph] * A.ease) * [.55, .62, .66][ph];
  const cx = () => 200 + Math.sin(t * [.6, .8, .9][ph] * A.ease) * [24, 50, 62][ph], cy = () => 532 + Math.max(0, Math.sin(t * 2.3)) * 12;
  const bx = () => 460 - ((t * 125) % 560);
  const fail = s => { miss++; tries--; note = s; nt = 1.2; Snd.play('bad'); st = 'gone'; ct = 0; if (tries <= 0) A.lose(); };
  return {
    update(dt) {
      t += dt; nt -= dt; ct += dt; wt -= dt;
      if (wt <= 0 && st === 'swing') { wind = ph ? pick([-1, 1]) * rand(55, [0, 95, 85][ph]) * A.ease : 0; wt = 5; }
      if (st === 'drop') {
        w.vy += 620 * dt; w.vx += wind * dt; w.x += w.vx * dt; w.y += w.vy * dt; w.r += w.vx * .004 * dt;
        if (ph === 2 && Math.abs(w.x - bx()) < 38 && Math.abs(w.y - 372) < 26) { steal = true; Snd.play('coo'); fail('비둘기가 채 갔다!'); return; }
        const hy = cy() - 38;
        if (w.y >= hy && w.y < hy + 40 && Math.abs(w.x - cx()) < [42, 38, 37][ph] / Math.sqrt(A.ease)) { st = 'on'; ct = 0; Snd.play('star'); A.shake(6); note = ['착륙! …어?', '붙었다! …어??', '완벽한 밀착!'][ph]; nt = 1.6; }
        else if (w.y > 640) fail(pick(['바닥에 착륙했다', '회장님 눈이 떠질 뻔했다', '하객이 쥐인 줄 알았다']));
      } else if (st === 'gone' && ct > .8) { st = 'swing'; steal = false; }
      else if (st === 'on' && ct > 1.7) {
        if (ph === 2) return A.win(Math.max(40, 100 - miss * 17)); ph++; wt = 0; st = 'swing'; Snd.play('choo'); note = ph === 1 ? '재채기에 날아갔다! 바람 주의' : '또 날아갔다! 비둘기 주의'; nt = 2;
      }
    },
    draw() {
      BG.stage(t); const a = ang(), x = px + Math.sin(a) * R, y = py + Math.cos(a) * R, X = cx(), Yh = cy();
      person('chair', X, Yh, 1.12, st === 'on' ? (ct > 1.2 && ph < 2 ? 'shock' : 'smile') : 'sleep', { len: 260, wig: st === 'on', wigOpt: { eyes: ph === 2 ? 'mad' : null } });
      if (st !== 'on') txt('쿨…', X + 62, Yh - 38, 25, { rot: -.15 });
      rect(X - 66, Yh + 84, 132, 180, { fill: '#c98f58' }); txt('회장', X, Yh + 116, 24, { big: 1 });
      person('me', 356, 152, .5, st === 'drop' ? 'panic' : 'hold', { len: 40 });
      poly([[332, 176], [px, 126]], { w: 3 }); line(150, 126, 250, 126, { w: 6 });
      if (st === 'swing') { line(px, py, x, y - 26, { w: 3 }); wig(x, y, .92, { rot: -a * .6, eyes: 'mad', arms: ph === 2 ? t : null }); }
      if (st === 'drop') wig(w.x, w.y, .92, { rot: w.r, eyes: 'open' });
      if (ph && wind && st !== 'on') { const d = Math.sign(wind); for (let i = 0; i < 3; i++) { const q = ((t * 1.4 + i / 3) % 1); curve([[200 - d * 170 + d * q * 300, 316 + i * 30], [200 - d * 140 + d * q * 300, 308 + i * 30], [200 - d * 104 + d * q * 300, 318 + i * 30]], { c: '#79a9ea', w: 4 }); } txt(d > 0 ? '바람 →' : '← 바람', d > 0 ? 52 : 348, 296, 24, { out: '#fff' }); }
      if (ph === 2) { pigeon(bx(), 372, t, -1); if (steal) wig(bx(), 398, .6, { eyes: 'open' }); }
      txt(`${ph + 1}차 시도`, 18, 146, 27, { al: 'left', out: '#fff' }); txt(`남은 줄 ${tries}개`, 18, 174, 23, { al: 'left', out: '#fff', c: tries < 3 ? RED : INK });
      if (nt > 0) txt(note, 200, 440, 28, { out: HL }); else if (st === 'swing' && !ph && !miss) txt('탭하면 줄을 놓는다', 200, 440, 26, { out: '#fff' });
    },
    down() { if (st !== 'swing') return; const a = ang(), da = (ang2(t + .01) - a) / .01; w = { x: px + Math.sin(a) * R, y: py + Math.cos(a) * R, vx: Math.cos(a) * R * da * .3, vy: 0, r: -a * .6 }; st = 'drop'; Snd.play('whoosh'); },
    get dbg() { return { t, ph, st, wind, ang: ang2, cx, R, px, py, bx }; },
  };
  function ang2(q) { return Math.sin(q * [1.6, 1.75, 1.85][ph] * A.ease) * [.55, .62, .66][ph]; }
}

/* ───────── 이야기와 미션 목록 ─────────
   장면: [배경, [[인물, x, y, 크기, 표정, 옵션], ...]] / 대사: [말하는 이, 내용, 바뀌는 장면?] */
const MISSIONS = [
  { id: 'subway', time: '08:00', title: '가방 속의 승객', kind: '순발력', make: mSubway, hair: [352, 214, 6],
    how: '기어 나온 <b>가발만</b> 톡톡 눌러 집어넣기. 할머니 머리와 진짜 고양이는 누르면 안 됩니다.', tag: '3번 들키면 끝',
    story: [
      ['n', '입사 3일 차. 어젯밤 첫 회식의 기억이 없다.', ['bed', [['me', 200, 350, 1.4, 'sleep', { len: 90 }]]]],
      ['me', '으음… 고양이야, 저리 가…', ['bed', [['me', 200, 350, 1.4, 'sleep', { len: 90 }], ['wig', 264, 420, 1, { eyes: 'open' }]]]],
      ['me', '……나 고양이 안 키우는데?', ['bed', [['me', 200, 350, 1.4, 'panic', { len: 90 }], ['wig', 264, 420, 1, { eyes: 'happy' }]]]],
      ['me', '이거 회장님 가발이잖아!!!', ['bed', [['me', 160, 350, 1.4, 'shock', { len: 90 }], ['wig', 290, 380, 1.4, { eyes: 'open' }]]]],
      ['n', '오늘 오후 6시, 회사 창립 50주년 기념식. 그 전까지 아무도 모르게 돌려놔야 한다.'],
      ['me', '일단 가방에 넣자. 가발이 도망칠 리도 없고.', ['subway', [['me', 200, 330, 1.4, 'smile'], ['wig', 300, 480, .9, { eyes: 'mad', legs: 1 }]]]],
    ], fails: [['지하철에 정체불명 털짐승', '목격자 “저와 눈이 마주쳤어요”'], ['할머니 파마에 손댄 20대', '피해자 “어제 한 머린데”'], ['가발, 환승 성공', '교통카드는 주인 것으로 밝혀져']] },
  { id: 'elev', time: '08:50', title: '밀실 가스 사건', kind: '타이밍', make: mElev, hair: [44, 226, 9],
    how: '<b>꾹 눌러</b> 참고, 띵동·재채기·전화벨이 <b>울리는 동안만</b> 손을 떼서 방출. 재채기는 가끔 속임수입니다.', tag: '압력이나 의심이 꽉 차면 끝',
    story: [
      ['n', '우리 사무실은 9층. 엘리베이터는 만원.', ['elev', [['choi', 80, 300, 1, 'flat'], ['park', 320, 300, 1, 'flat'], ['me', 200, 360, 1.3, 'flat']]]],
      ['me', '(가발은 가방에 잘 있고… 이제 조용히 올라가기만…)'],
      ['n', '꾸르르르르르륵.', ['elev', [['choi', 80, 300, 1, 'flat', { look: 1 }], ['park', 320, 300, 1, 'flat', { look: -1 }], ['me', 200, 360, 1.3, 'panic']]]],
      ['me', '(어제 삼겹살 24인분이… 지금 나오겠다고…?)', ['elev', [['choi', 80, 300, 1, 'angry', { look: 1 }], ['park', 320, 300, 1, 'angry', { look: -1 }], ['me', 200, 360, 1.3, 'hold']]]],
    ], fails: [['신입사원, 엘리베이터서 화학전', '9층까지 생존자 전원 계단 이용'], ['“범인은 이 안에 있다”', '박 부장, 코로 수사 착수'], ['승강기 안전검사 긴급 실시', '검사원 “기계 문제는 아닙니다”']] },
  { id: 'night', time: '09:30', title: '사라진 기억', kind: '추리', puzzle: 'order',
    how: '어젯밤 증거 6장을 <b>일어난 순서대로</b> 누르고, 가발을 <b>주운 곳</b>을 찾으세요.', tag: '틀리면 힌트가 나옵니다',
    story: [
      ['me', '대체 어디서 주운 거지? 주머니에서 증거가 쏟아진다.', ['office', [['me', 200, 330, 1.4, 'panic', { len: 90 }], ['wig', 320, 420, .8, { eyes: 'open' }]]]],
      ['wig', '(휘파람)', ['office', [['me', 160, 330, 1.4, 'flat', { len: 90, look: 1 }], ['wig', 310, 400, 1, { eyes: 'happy' }]]]],
      ['me', '……방금 휘파람 불었어?'],
    ] },
  { id: 'laugh', time: '11:00', title: '긴급 전체 훈화', kind: '균형', make: mLaugh, hair: [348, 236, 8],
    how: '웃음이 차오르면 <b>톡 눌러</b> 허벅지 꼬집기. 너무 많이 꼬집으면 비명이 나옵니다.', tag: '웃음도 비명도 꽉 차면 끝',
    story: [
      ['n', '전 직원 긴급 소집. 회장님이 단상에 올랐다.', ['hall', [['chair', 200, 250, 1.3, 'angry', { len: 200 }]]]],
      ['chair', '여러분. 저 오늘… 뭐 달라진 거 없습니까?'],
      ['n', '남은 머리카락은 정확히 세 가닥이었다.', ['hall', [['chair', 200, 290, 2.3, 'flat', { len: 160 }]]]],
      ['choi', '피… 피부가 좋아지셨습니다!', ['hall', [['choi', 110, 330, 1.2, 'panic'], ['me', 280, 340, 1.2, 'hold']]]],
      ['me', '(웃으면 죽는다. 웃으면 죽는다. 웃으면 죽는다.)'],
    ], fails: { laugh: [['신입, 훈화 중 폭소', '회장 “어디가 웃겼나” 재차 질문'], ['웃음소리 7층까지', '7층 “무슨 좋은 일 있나요”']], ouch: [['훈화 중 돌고래 비명', '회장, 감동의 함성으로 오해'], ['허벅지 산재 신청 접수', '사유란에 “자해 아닌 인내”']] } },
  { id: 'cutlet', time: '12:30', title: '마지막 한 점', kind: '눈치', make: mCutlet, hair: [356, 336, 10],
    how: '<b>꾹 누르면</b> 젓가락 전진. 부장님이 “흠…?” 하면 바로 손 떼기. 집은 다음 <b>입까지</b> 와야 성공.', tag: '3번 들키거나 늦으면 끝',
    story: [
      ['n', '부장님이 점심을 사신다. 돈가스 하나. 둘이서.', ['food', [['park', 120, 290, 1.3, 'smile'], ['me', 290, 310, 1.3, 'flat']]]],
      ['n', '여덟 조각 중 여섯 조각은 부장님이, 한 조각은 내가 먹었다.', ['food', [['park', 120, 290, 1.3, 'smug'], ['me', 290, 310, 1.3, 'cry']]]],
      ['park', '한 점 남았네? 자네 먹… 음, 아니야. 라떼는 말이야…', ['food', [['park', 120, 290, 1.3, 'sleep'], ['me', 290, 310, 1.3, 'angry']]]],
      ['me', '(가발은 가발이고, 저건 내 거다.)'],
    ], fails: { x: [['돈가스 한 점에 무너진 신뢰', '부장 “말을 하지 그랬나, 안 줬겠지만”'], ['젓가락 불법 침입 현행범', '국과수, 튀김가루 채취'], ['“저는 파슬리를 집으려 했습니다”', '파슬리는 처음부터 없었다']], late: [['마지막 한 점, 부장 입으로', '신입 “눈앞에서 사라졌다”']] } },
  { id: 'liar', time: '14:00', title: '세 명의 용의자', kind: '추리', puzzle: 'liar',
    how: '진술의 <b>참과 거짓 개수</b>를 단서로 범인을 찾으세요. 사건은 두 개입니다.', tag: '틀리면 힌트가 나옵니다',
    story: [
      ['me', '편의점에서 주웠다면, 회장님 머리에서 가발을 벗긴 사람은 따로 있다.', ['office', [['me', 200, 330, 1.4, 'smug', { len: 90 }]]]],
      ['n', '노래방에서 회장님 옆에 있던 세 사람을 탕비실로 불렀다.', ['office', [['park', 80, 320, 1.1, 'flat', { len: 120 }], ['choi', 200, 320, 1.1, 'panic', { len: 120 }], ['lee', 320, 320, 1.1, 'smug', { len: 120 }]]]],
      ['park', '자네 지금… 부장을 취조하는 건가?', ['office', [['park', 80, 320, 1.1, 'angry', { len: 120 }], ['choi', 200, 320, 1.1, 'panic', { len: 120 }], ['lee', 320, 320, 1.1, 'smug', { len: 120 }]]]],
      ['me', '사은품 설문조사입니다.'],
    ],
    after: [
      ['lee', '맞아요, 제가 벗겼어요. 근데 빼돌린 게 아니라 부탁받은 거예요.', ['office', [['lee', 200, 330, 1.5, 'flat', { len: 90 }]]]],
      ['me', '누구한테요?', ['office', [['me', 110, 330, 1.2, 'flat', { len: 90, look: 1 }], ['lee', 290, 330, 1.2, 'flat', { len: 90 }]]]],
      ['lee', '……가발한테요.', ['office', [['me', 110, 330, 1.2, 'shock', { len: 90 }], ['lee', 290, 330, 1.2, 'smug', { len: 90 }]]]],
    ] },
  { id: 'sleep', time: '15:00', title: '눈꺼풀 1톤 회의', kind: '버티기', make: mSleep, hair: [36, 238, 7],
    how: '화면을 <b>연타</b>해서 눈을 뜨세요. 질문이 오면 <b>가장 그럴듯한 헛소리</b>를 고르기.', tag: '잠들거나 3번 틀리면 끝',
    story: [
      ['me', '가발이 부탁을 했다고…? 말이 되나…?', ['meet', [['me', 200, 300, 1.4, 'flat', { len: 110 }]]]],
      ['park', '자, 두 시간만 짧게 회의하지.', ['meet', [['park', 200, 290, 1.4, 'smile', { len: 110 }]]]],
      ['n', '점심 직후. 창가 자리. 에어컨 고장. 돈가스.', ['meet', [['me', 200, 300, 1.4, 'sleep', { len: 110 }]]]],
    ], fails: { sleep: [['회의 중 코골이 87데시벨', '참석자 “발표보다 유익했다”'], ['신입, 회의실서 겨울잠', '기상 예정일은 3월'], ['책상에 이마 자국 발견', '전문가 “깊은 고뇌의 흔적”']], quiz: [['“두 눈으로 봅니다” 발언 파장', '주가 0.3% 상승'], ['신입 답변에 회의실 정적', '정수기 소리만 들려']] } },
  { id: 'sneak', time: '16:00', title: '저는 화분입니다', kind: '변장', make: mSneak, hair: [40, 172, 8],
    how: '손을 떼면 걷습니다. 비서가 물건 이름을 말하면 그 <b>변장 버튼을 꾹</b> 누르고, 다시 돌아설 때까지 유지.', tag: '3번 들키면 끝 · PC는 1 2 3 키',
    story: [
      ['n', '이 주임의 제보. “가발은 밤마다 회장실 금고에 갔어요.”', ['hallway', [['me', 200, 330, 1.4, 'smug']]]],
      ['me', '회장실 앞은 비서실. 숨을 곳은… 없다.', ['hallway', [['me', 100, 330, 1.2, 'panic', { look: 1 }], ['sec', 300, 300, 1.2, 'angry']]]],
      ['wig', '(가방에서 쪽지가 나온다: “화분인 척하세요”)', ['hallway', [['me', 130, 330, 1.3, 'flat', { look: 1 }], ['wig', 280, 400, 1.1, { eyes: 'happy', arms: 1 }]]]],
      ['me', '너 글도 써?!'],
    ], fails: [['걸어 다니는 정수기 검거', '비서 “온수가 안 나와서 알았다”'], ['회장실 앞 화분, 재채기해', '식물학계 발칵'], ['초대 회장 초상화가 윙크', '직원들 집단 퇴마 신청']] },
  { id: 'safe', time: '17:00', title: '금고의 네 자리', kind: '추리', puzzle: 'safe',
    how: '오늘 겪은 일이 <b>모두 단서</b>입니다. 쪽지와 수첩을 맞춰 비밀번호 네 자리를 여세요.', tag: '틀리면 힌트가 나옵니다',
    story: [
      ['me', '이게 그 금고… 문에 쪽지가 붙어 있다.', ['safe', [['me', 200, 440, 1.3, 'flat']]]],
      ['wig', '……', ['safe', [['me', 120, 440, 1.2, 'flat', { look: 1 }], ['wig', 290, 440, 1.2, { eyes: 'open' }]]]],
      ['me', '너, 알고 있지? 비밀번호.'],
      ['wig', '(말없이 먼 산을 본다)', ['safe', [['me', 120, 440, 1.2, 'angry', { look: 1 }], ['wig', 290, 440, 1.2, { eyes: 'open', look: 2 }]]]],
    ],
    after: [
      ['n', '금고 안에는 낡은 책 한 권. 제목은 『회장님 사용 설명서』.', ['safe', [['book', 200, 230, 1.4]]]],
      ['n', '“1장. 회장님(가발)을 받침대(사람) 위에 올려 주십시오.”'],
      ['me', '……받침대?', ['safe', [['me', 200, 400, 1.6, 'flat']]]],
      ['n', '“50년간 이 회사를 이끈 것은 가발이다. 사람은 월급 받는 받침대다. 현재 7대째.”', ['safe', [['book', 200, 230, 1.4]]]],
      ['me', '진짜 회장님이… 너였어?!', ['safe', [['me', 110, 440, 1.2, 'shock', { look: 1 }], ['wig', 290, 420, 1.5, { eyes: 'open' }]]]],
      ['wig', '퇴사하고 싶었네. 50년 만근이야. 연차도 못 썼어.', ['safe', [['me', 110, 440, 1.2, 'cry'], ['wig', 290, 420, 1.5, { eyes: 'open', arms: 1 }]]]],
      ['me', '말도 하시네요…'],
    ] },
  { id: 'land', time: '18:00', title: '가발 착륙 작전', kind: '끝판', make: mLand, hair: [44, 236, 3],
    how: '흔들리는 가발을 <b>탭해서 투하</b>, 조는 회장님 머리에 착륙시키기. 세 번 씌워야 끝납니다.', tag: '실패는 5번까지',
    story: [
      ['n', '창립 50주년 기념식. 회장님(받침대)은 단상에서 졸고 있다.', ['stage', [['chair', 200, 420, 1.4, 'sleep']]]],
      ['wig', '돌아가기 싫다네.', ['stage', [['me', 120, 340, 1.3, 'panic', { look: 1 }], ['wig', 290, 340, 1.5, { eyes: 'mad', arms: 1 }]]]],
      ['me', '오늘만요! 저 아직 수습이란 말이에요!', ['stage', [['me', 120, 340, 1.3, 'cry'], ['wig', 290, 340, 1.5, { eyes: 'mad', arms: 1 }]]]],
      ['n', '나대리는 천장으로 올라갔다. 줄 하나와 가발 하나를 들고.'],
    ], fails: [['기념식 상공에 미확인 털 물체', '공군 “우리 것 아니다”'], ['가발, 케이크에 불시착', '하객 “초콜릿인 줄 알고 먹었다”'], ['회장 받침대, 결국 감기', '“정수리가 시렸다”']] },
];
const ENDING = {
  normal: [
    ['chair', '여러분! 저는 오늘… 어쩐지 가득 찬 기분입니다!', ['stage', [['chair', 200, 380, 1.6, 'smile', { wig: true, wigOpt: { eyes: 'mad' } }]]]],
    ['n', '기립박수. 아무도 눈치채지 못했다. 회사는 무사하다.', ['stage', [['park', 80, 340, 1.1, 'cry'], ['choi', 200, 340, 1.1, 'smile'], ['lee', 320, 340, 1.1, 'smug']]]],
    ['wig', '나대리. 자네 두상이 참 좋더군.', ['office', [['me', 110, 330, 1.2, 'panic', { len: 90, look: 1 }], ['wig', 290, 330, 1.6, { eyes: 'open' }]]]],
    ['n', '이튿날, 인사발령. 나대리, 특별 승진. 새 직책은…', ['office', [['me', 200, 330, 1.5, 'smile', { len: 90 }]]]],
    ['n', '「예비 받침대 (8대)」', ['office', [['me', 200, 340, 1.7, 'cry', { len: 90 }], ['wig', 200, 282, 1.45, { eyes: 'happy' }]]]],
  ],
  secret: [
    ['me', '……회장님. 여기 회장님이 흘리신 머리카락 열 가닥이요.', ['stage', [['me', 120, 340, 1.3, 'flat', { look: 1 }], ['wig', 290, 340, 1.5, { eyes: 'open' }]]]],
    ['wig', '자네… 이걸 하루 종일 주웠나? 근무 시간에?', ['stage', [['me', 120, 340, 1.3, 'smile'], ['wig', 290, 340, 1.5, { eyes: 'open', arms: 1 }]]]],
    ['me', '가세요. 여긴 제가 어떻게든 해볼게요.'],
    ['n', '그날 저녁, 받침대는 처음으로 자기 머리로 인사했다. 박수가 더 컸다.', ['stage', [['chair', 200, 380, 1.6, 'smile']]]],
    ['n', '일주일 뒤. 발신인이 없는 엽서 한 장.', ['office', [['me', 200, 330, 1.5, 'smile', { len: 90 }]]]],
    ['wig', '바람이 이렇게 좋은 거였군. 추신. 갈매기가 자꾸 알을 낳네.', ['sea', [['wig', 200, 400, 2.1, { eyes: 'happy', arms: 1 }], ['pigeon', 208, 306, 1]]]],
  ],
};
const TITLES = [[30, '전설의 가발술사', '표정 하나 안 바뀌고 회사를 구했다'], [25, '태연함의 화신', '심장이 없거나, 있어도 숨긴다'], [18, '눈치 9단 신입', '들킬 뻔했지만 안 들켰으면 된 거다'], [12, '수습 연장 대상자', '인사팀이 자네를 지켜보고 있다'], [0, '걸어 다니는 산업재해', '그래도 6시 전에 끝냈다']];
