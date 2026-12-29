'use strict';
/* 추리 미션. mount(root, A): A.solve(틀린 횟수), A.hair(남은 머리카락 버튼 만들기) */
function mini(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const old = ctx, os = seq;
  ctx = c.getContext('2d'); ctx.scale(2, 2); fn(); ctx = old; seq = os; return c;
}
const EL = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

const PUZZLES = {
  order(root, A) {
    let bad = 0, sel = [];
    const EV = [
      ['고깃집 영수증', '21:10 결제. 삼겹살 24인분. 회장님이 머리를 쓸어 넘기며 서명.'],
      ['노래방 사진', '고깃집 계산하고 30분 뒤. 탬버린 치는 회장님, 머리숱 풍성.'],
      ['붕어빵 트럭 사진', '벽시계 10시 30분. 회장님 머리가 반짝! 내 손에는 붕어빵뿐.'],
      ['편의점 영수증', '22:45. 컵라면 2개. 나무젓가락은 1개.'],
      ['엄마와 통화', '컵라면 사고 5분 뒤. “엄마, 고양이가 내 옆에서 라면 먹어!”'],
      ['택시 영수증', '23:20. 승객 1명, 반려동물 1마리 (털 많이 날림).'],
    ];
    const idx = [3, 1, 5, 0, 4, 2];
    const el = EL(`<div class="sheet"><h2>증거를 일어난 순서대로 눌러라</h2><div class="hint" role="status"></div><div class="ev scroll">${idx.map(i => `<button data-i="${i}"><b>${EV[i][0]}</b>${EV[i][1]}</button>`).join('')}</div><div class="row"><button class="b" data-a="clear">다시 고르기</button><button class="b go" data-a="ok" disabled>확인</button></div></div>`);
    root.append(el); A.hair(el, 'top:-6px;right:-8px');
    const hint = el.querySelector('.hint'), ok = el.querySelector('[data-a=ok]');
    const paint = () => { el.querySelectorAll('.ev button').forEach(b => { const n = sel.indexOf(+b.dataset.i); b.classList.toggle('on', n >= 0); b.querySelector('.no')?.remove(); if (n >= 0) b.append(EL(`<span class="no">${n + 1}</span>`)); }); ok.disabled = sel.length < 6; };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i) { const i = +b.dataset.i, n = sel.indexOf(i); if (n >= 0) sel.splice(n, 1); else sel.push(i); Snd.play('tap'); paint(); }
      if (b.dataset.a === 'clear') { sel = []; Snd.play('tap'); paint(); }
      if (b.dataset.a === 'ok') {
        if (sel.every((v, i) => v === i)) { Snd.play('star'); place(); }
        else { bad++; Snd.play('bad'); const c = sel.filter((v, i) => v === i).length; hint.textContent = `제자리에 있는 증거는 ${c}장. ` + ['시각이 없는 카드는 다른 카드를 기준으로 계산해 보자.', '사진은 21:40과 22:30, 통화는 22:50이다.'][Math.min(bad - 1, 1)]; }
      }
    });
    function place() {
      const ans = '편의점', H = ['붕어빵 트럭에서 내 손에는 붕어빵뿐이었다. 가발은 그 뒤에 만났다.', '택시를 탈 때는 이미 ‘반려동물’과 함께였다. 그 고양이, 정말 고양이였을까?'];
      let n = 0;
      el.replaceChildren(EL('<h2>그럼 가발을 주운 곳은?</h2>'), EL(`<div class="memo nb scroll">${EV.map((v, i) => `${i + 1}. <b>${v[0]}</b> ${v[1]}`).join('\n')}</div>`), hint, EL(`<div class="opts">${['노래방', '붕어빵 트럭', '편의점', '택시 안'].map(s => `<button class="b">${s}</button>`).join('')}</div>`));
      hint.textContent = ''; el.querySelector('.memo').style.fontSize = '20px';
      el.querySelector('.opts').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.textContent === ans) A.solve(bad, '라면을 먹던 고양이, 그게 가발이었다. 붕어빵 때는 없었고 택시 때는 있었으니, 주운 곳은 편의점!');
        else { bad++; b.disabled = true; Snd.play('bad'); hint.textContent = H[Math.min(n++, 1)]; }
      });
    }
  },
  liar(root, A) {
    let bad = 0, round = 0;
    const R = [
      { h: '사건 1. 누가 가발을 벗겼나?', rule: '세 사람 중 <b>진실을 말한 사람은 딱 한 명</b>이다.', s: ['“최 과장이 벗겼어. 내가 봤어.”', '“난 아니야. 난 탬버린만 쳤어.”', '“저도 아닌데요?”'], o: ['박 부장', '최 과장', '이 주임'], a: 2,
        t: ['한 명씩 범인이라고 가정하고, 참말이 몇 개인지 세어 보자.', '최 과장이 범인이면 박 부장과 이 주임의 말이 모두 참. 진실이 두 개라 탈락!'] },
      { h: '사건 2. 가발은 밤마다 어디로 갔나?', rule: '이번에는 세 사람 중 <b>거짓말한 사람이 딱 한 명</b>이다.', s: ['“회장실 아니면 탕비실로 갔어.”', '“탕비실이랑 창고는 아니야.”', '“창고로 들어갔어요.”'], o: ['회장실', '탕비실', '창고', '옥상'], a: 0,
        t: ['장소 하나를 고르고 거짓말이 몇 개인지 세어 보자. 하나여야 한다.', '탕비실이라면 최 과장과 이 주임이 둘 다 거짓말쟁이. 탈락!'] },
    ];
    const el = EL('<div class="sheet"></div>'); root.append(el);
    const show = () => {
      const r = R[round]; let n = 0;
      el.replaceChildren(EL(`<h2>${r.h}</h2>`), EL(`<div class="memo" style="padding:7px 14px">${r.rule}</div>`), EL('<div class="sus scroll"></div>'), EL('<div class="hint" role="status"></div>'), EL(`<div class="opts ${r.o.length === 3 ? 'three' : ''}">${r.o.map((o, i) => `<button class="b" data-i="${i}">${o}</button>`).join('')}</div>`));
      ['park', 'choi', 'lee'].forEach((p, i) => { const d = EL(`<div class="s"><div><small>${NAME[p]}</small>${r.s[i]}</div></div>`); d.prepend(mini(78, 78, () => person(p, 39, 44, .72, [['angry', 'panic', 'smug'], ['smug', 'flat', 'smile']][round][i], { len: 60 }))); el.querySelector('.sus').append(d); });
      if (round) A.hair(el, 'top:-6px;right:-8px');
      el.querySelector('.opts').onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (+b.dataset.i === r.a) { Snd.play('star'); if (round++) A.solve(bad, '회장실이면 거짓말쟁이는 이 주임 한 명뿐. 가발은 밤마다 스스로 회장실 금고에 드나들었다!'); else { A.say('범인은 이 주임! 그런데 하나 더…'); show(); } }
        else { bad++; b.disabled = true; Snd.play('bad'); el.querySelector('.hint').textContent = r.t[Math.min(n++, 1)]; }
      };
    };
    show();
  },
  safe(root, A) {
    let bad = 0, v = '', tab = 'memo';
    const memo = '<b>비밀번호를 잊은 나에게</b>\n· 내가 떠난 자리에 남은 가닥\n· 부장이 혼자 먹어 치운 조각\n· 네가 매일 올라가는 층\n· 그날 밤 우리가 먹은 컵라면\n\n단, <b>실제로 일어난 순서</b>대로 누를 것.\n밤은 아침보다 먼저 온다.';
    const note = '<b>나대리의 수첩</b>\n08:50 9층 사무실로 출근. 참사.\n09:30 어젯밤 편의점 영수증 발견. 컵라면 2개, 젓가락 1개.\n11:00 훈화 45분. 회장님 남은 머리 3가닥.\n12:30 돈가스 8조각. 부장님이 6조각.\n14:00 용의자 3명. 전원 수상함.\n15:00 회의 2시간. 기억 없음.';
    const H = ['네 가지 답을 먼저 구하자. 가닥 3, 조각 6, 층은 수첩 맨 위에.', '컵라면은 ‘어젯밤’ 일이다. 그러니 맨 앞!', '컵라면 → 출근 → 훈화 → 점심. 숫자만 옮기면 끝.'];
    const el = EL(`<div class="sheet"><div class="lcd" aria-live="polite">${'<span></span>'.repeat(4)}</div><div class="tabs"><button class="b" data-t="memo">금고 쪽지</button><button class="b" data-t="note">내 수첩</button></div><div class="memo scroll"></div><div class="hint" role="status"></div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `<button class="b" data-n="${n}">${n}</button>`).join('')}<button class="b" data-n="x" aria-label="지우기">지움</button><button class="b" data-n="ok" style="background:var(--hl)">열기</button></div></div>`);
    root.append(el);
    const paint = () => { el.querySelectorAll('.lcd span').forEach((s, i) => s.textContent = v[i] || ''); el.querySelector('.memo').innerHTML = tab === 'memo' ? memo : note; el.querySelector('.memo').classList.toggle('nb', tab === 'note'); el.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tab)); };
    paint(); A.hair(el, 'top:6px;right:-6px');
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; const n = b.dataset.n;
      if (b.dataset.t) { tab = b.dataset.t; Snd.play('tap'); }
      if (n === 'x') v = v.slice(0, -1); else if (n && n !== 'ok' && v.length < 4) { v += n; Snd.play('tap'); }
      if (n === 'ok') {
        if (v === '2936') return A.solve(bad, '철컥! 어젯밤 라면 2, 출근 9층, 머리 3가닥, 돈가스 6조각. 금고가 열렸다.');
        Snd.play('bad'); if (v.length === 4) { el.querySelector('.hint').textContent = H[Math.min(bad, 2)]; bad++; } else A.say('네 자리를 다 눌러야 한다'); v = '';
      }
      paint();
    });
  },
};
