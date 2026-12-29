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
  { id: 'subway', time: '08:00', title: '머리 위의 승객', kind: '균형', make: mBalance, hair: [368, 250, 6],
    how: '화면을 <b>좌우로 끌어서</b> 몸을 움직이고, 머리 위 가발이 떨어지지 않게 회사까지 버티기.', tag: '떨어뜨리면 끝 · PC는 방향키도 가능',
    story: [
      ['n', '입사 3일 차. 어젯밤 첫 회식의 기억이 없다.', ['bed', [['me', 200, 350, 1.4, 'sleep', { len: 90 }]]]],
      ['me', '으음… 고양이야, 저리 가…', ['bed', [['me', 200, 350, 1.4, 'sleep', { len: 90 }], ['wig', 264, 420, 1, { eyes: 'open' }]]]],
      ['me', '……나 고양이 안 키우는데?', ['bed', [['me', 200, 350, 1.4, 'panic', { len: 90 }], ['wig', 264, 420, 1, { eyes: 'happy' }]]]],
      ['me', '이거 회장님 가발이잖아!!!', ['bed', [['me', 160, 350, 1.4, 'shock', { len: 90 }], ['wig', 290, 380, 1.4, { eyes: 'open' }]]]],
      ['n', '오늘 오후 6시, 회사 창립 50주년 기념식. 그 전까지 아무도 모르게 돌려놔야 한다.'],
      ['n', '그런데 만원 지하철에서 가방 지퍼가 터졌다.', ['subway', [['me', 200, 400, 1.4, 'shock'], ['wig', 310, 520, .9, { eyes: 'happy', legs: 1 }]]]],
      ['me', '숨길 곳이… 여기밖에 없어. 내 머리다. 이건 원래 내 머리다.', ['subway', [['me', 200, 400, 1.4, 'hold'], ['wig', 200, 340, 1.3, { eyes: 'open' }]]]],
    ], fails: [['20대 회사원, 머리가 떨어져', '목격자 “본인이 다시 주워 썼다”'], ['지하철에 정체불명 털짐승', '승객 대피, 비둘기는 남아'], ['머리 위 3층 무허가 증축', '구청 “건축 신고 안 했다”']] },
  { id: 'elev', time: '08:50', title: '밀실 가스 사건', kind: '타이밍', make: mElev, hair: [44, 226, 9],
    how: '<b>꾹 눌러</b> 참고, 띵동·재채기·전화벨이 <b>울리는 동안만</b> 손을 떼서 방출. 재채기는 가끔 속임수입니다.', tag: '압력이나 의심이 꽉 차면 끝',
    story: [
      ['n', '우리 사무실은 9층. 엘리베이터는 만원.', ['elev', [['choi', 80, 300, 1, 'flat'], ['park', 320, 300, 1, 'flat'], ['me', 200, 360, 1.3, 'flat']]]],
      ['me', '(가발은 속주머니에 잘 있고… 이제 조용히 올라가기만…)'],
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
  { id: 'laugh', time: '11:00', title: '긴급 전체 훈화', kind: '표정 관리', make: mPoker, hair: [352, 250, 8],
    how: '멋대로 웃는 <b>내 얼굴을 손으로 잡아당겨</b> 정색하기. 눈은 위로, 입꼬리는 아래로. 회장님이 쳐다볼 때 네 군데 모두 초록이면 통과.', tag: '3번 들키면 끝 · 두 손가락도 됩니다',
    story: [
      ['n', '전 직원 긴급 소집. 회장님이 단상에 올랐다.', ['hall', [['chair', 200, 250, 1.3, 'angry', { len: 200 }]]]],
      ['chair', '여러분. 저 오늘… 뭐 달라진 거 없습니까?'],
      ['n', '남은 머리카락은 정확히 세 가닥이었다.', ['hall', [['chair', 200, 290, 2.3, 'flat', { len: 160 }]]]],
      ['choi', '피… 피부가 좋아지셨습니다!', ['hall', [['choi', 110, 330, 1.2, 'panic'], ['me', 280, 340, 1.2, 'hold']]]],
      ['me', '(웃으면 죽는다. 웃으면 죽는다. 웃으면 죽는다.)'],
    ], fails: { laugh: [['신입, 훈화 중 폭소', '회장 “어디가 웃겼나” 재차 질문'], ['웃음소리 7층까지', '7층 “무슨 좋은 일 있나요”']], ouch: [['훈화 중 돌고래 비명', '회장, 감동의 함성으로 오해'], ['허벅지 산재 신청 접수', '사유란에 “자해 아닌 인내”']] } },
  { id: 'cutlet', time: '12:30', title: '마지막 한 점', kind: '눈치', make: mGaze, hair: [364, 470, 6],
    how: '부장님은 <b>양쪽 눈이 따로</b> 움직입니다. 노란 시선을 피해 손을 끌고 가서 돈가스를 집고, <b>입까지</b> 돌아오기.', tag: '3번 들키거나 늦으면 끝',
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
  { id: 'sleep', time: '15:00', title: '머리 무게 1톤 회의', kind: '버티기', make: mHead, hair: [30, 224, 7],
    how: '책상으로 떨어지는 <b>내 머리를 잡아 올리기</b>. 오래 잡으면 미끄러집니다. 질문이 오면 머리를 잡고 <b>끄덕끄덕</b> 또는 <b>도리도리</b>로 대답.', tag: '이마를 찧거나 틀리면 1번, 3번이면 끝',
    story: [
      ['me', '가발이 부탁을 했다고…? 말이 되나…?', ['meet', [['me', 200, 300, 1.4, 'flat', { len: 110 }]]]],
      ['park', '자, 두 시간만 짧게 회의하지.', ['meet', [['park', 200, 290, 1.4, 'smile', { len: 110 }]]]],
      ['n', '점심 직후. 창가 자리. 에어컨 고장. 돈가스.', ['meet', [['me', 200, 300, 1.4, 'sleep', { len: 110 }]]]],
    ], fails: { sleep: [['회의 중 코골이 87데시벨', '참석자 “발표보다 유익했다”'], ['신입, 회의실서 겨울잠', '기상 예정일은 3월'], ['책상에 이마 자국 발견', '전문가 “깊은 고뇌의 흔적”']], quiz: [['“퇴사하고 싶나” 질문에 끄덕', '본인 “목 운동이었다” 해명'], ['신입 답변에 회의실 정적', '정수기 소리만 들려']] } },
  { id: 'sneak', time: '16:00', title: '저는 화분입니다', kind: '변장', make: mPose, hair: [30, 208, 8],
    how: '비서가 고개를 돌리기 전에 <b>팔다리를 하나씩 끌어서</b> 분홍색 자세에 맞추기. 네 군데 모두 초록이면 물건으로 인정.', tag: '3번 들키면 끝',
    story: [
      ['n', '이 주임의 제보. “가발은 밤마다 회장실 금고에 갔어요.”', ['hallway', [['me', 200, 330, 1.4, 'smug']]]],
      ['me', '회장실 앞은 비서실. 숨을 곳은… 없다.', ['hallway', [['me', 100, 330, 1.2, 'panic', { look: 1 }], ['sec', 300, 300, 1.2, 'angry']]]],
      ['wig', '(쪽지를 내민다: “화분인 척하게”)', ['hallway', [['me', 130, 330, 1.3, 'flat', { look: 1 }], ['wig', 280, 400, 1.1, { eyes: 'happy', arms: 1 }]]]],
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
