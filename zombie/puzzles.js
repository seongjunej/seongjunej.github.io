'use strict';
/* 추리 미션. mount(root, A): A.solve(틀린 횟수), A.slip(연차 조각 버튼 만들기) */
function mini(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const old = ctx, os = seq;
  ctx = c.getContext('2d'); ctx.scale(2, 2); fn(); ctx = old; seq = os; return c;
}
const EL = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

/* 이빨 자국: gap번째 윗니가 비어 있다 */
function bite(gap, mark) {
  return mini(96, 56, () => { ctx.fillStyle = mark ? '#cfe3b4' : '#8e3a52'; ctx.fillRect(0, 0, 96, 56); for (let i = 0; i < 6; i++) { const x = 10 + i * 13; if (i !== gap) rect(x, 8 + Math.abs(i - 2.5) * 1.6, 10, 14, { fill: mark ? '#b0476a' : '#fff', w: 2, j: .4 }); rect(x, 34 - Math.abs(i - 2.5) * 1.6, 10, 13, { fill: mark ? '#b0476a' : '#fff', w: 2, j: .4 }); } });
}
const face1 = (k, m, z = 0, s = 78) => mini(s, s, () => person(k, s / 2, s * .56, s / 108, m, { len: 60, z }));

const PUZZLES = {
  /* 병마다 딱 하나의 증상과 모순된다 */
  diag(root, A) {
    const F = ['체온계: 4도', '맥박이 없다', '목이 한 바퀴 돌아간다', '어제 사이다만 마셨다', '거울 보며 양치했다', '팔에 물린 자국', '손이 늦게 움직인다', '이가 하나 빠졌다'];
    const D = [['감기 몸살', '온몸이 뻐근하고 몸이 굳는다. 열이 펄펄 끓어오른다.', 0, '감기라면 뜨거워야 한다. 지금 나는 거의 냉장고다.'],
      ['목 디스크', '팔이 저리고 손이 둔하다. 목이 뻣뻣해서 잘 돌아가지 않는다.', 2, '내 목은 안 돌아가는 게 아니라 너무 잘 돌아간다.'],
      ['숙취', '반응이 느리고 비틀거린다. 전날 마신 술이 원인이다.', 3, '술이 원인이라는데, 어제 뭘 마셨더라?'],
      ['과로', '피로로 이가 흔들린다. 심장이 쿵쾅쿵쾅 빨리 뛴다.', 1, '심장이 빨리 뛰기는커녕…'],
      ['뱀파이어', '몸이 차갑고 맥박이 없다. 물린 자국이 있다. 거울에 비치지 않는다.', 4, '오늘 아침에 내 얼굴을 어디서 봤지?']];
    let n = 0, bad = 0, miss = 0; const el = EL('<div class="sheet"></div>'); root.append(el);
    const show = () => {
      const d = D[n]; miss = 0;
      el.replaceChildren(EL(`<h2>의심 ${n + 1}/5. ${d[0]}</h2>`), EL(`<div class="memo"><b>검색 결과</b>\n${d[1]}</div>`), EL('<div class="ask">“나는 이 병이 아니야!” 증거는?</div>'), EL(`<div class="opts scroll">${[6, 2, 4, 0, 7, 3, 5, 1].map(i => `<button class="b" data-i="${i}">${F[i]}</button>`).join('')}</div>`), EL('<div class="hint" role="status"></div>'));
      if (n === 1) A.slip(el, 'top:-6px;right:-8px');
      el.querySelector('.opts').onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (+b.dataset.i === d[2]) { Snd.play('star'); if (++n < 5) { A.say(`${d[0]} 탈락!`); show(); } else last(); }
        else { bad++; b.disabled = true; Snd.play('bad'); el.querySelector('.hint').textContent = miss++ ? d[3] : '그건 이 병과 모순되지 않는다. 설명에서 나와 정반대인 부분을 찾자.'; }
      };
    };
    const last = () => { Snd.bgm(false); Snd.play('moan'); el.replaceChildren(EL('<h2>남은 검색 결과 1건</h2>'), EL('<div class="memo" style="font-size:25px"><b>좀비</b>\n반응이 느려진다.\n무릎이 굽혀지지 않는다.\n목이 한 바퀴 돌아간다.\n체온과 맥박이 없다.\n물린 뒤 하루 안에 완전히 변한다.\n\n<b>완치 사례: 없음</b></div>'), EL('<div style="flex:1"></div>'), EL('<button class="b go">……설마.</button>')); el.querySelector('.go').onclick = () => A.solve(bad, '병명은 좀비. 연차는 0일. 이제부터는 절대 들키면 안 된다.'); };
    show();
  },
  bite(root, A) {
    let bad = 0, n = 0;
    const Q = [
      { h: '질문 1. 나를 문 좀비는?', clue: '밤 <b>11시</b>에 물렸다. 문 사람 입에서 <b>마늘빵 냄새</b>가 났다.', a: 2,
        who: [['park', '<b>밤 10시 퇴근</b>. 야식 마늘빵.', 3], ['choi', '11시 30분 퇴근. 야식 마늘빵.', 2], ['guard', '밤샘 근무. 야식 마늘빵.', 3], ['lee', '11시 30분 퇴근. 마늘 알레르기.', 3]],
        t: ['빠진 윗니가 왼쪽에서 몇 번째인지 세어 보자. 자국은 네 번째가 비어 있다.', '11시에 회사에 있었고, 마늘빵을 먹을 수 있는 사람만 남기자.'] },
      { h: '질문 2. 그럼 경비 아저씨를 문 사람은?', clue: '경비 아저씨의 증언: “<b>그저께</b>였어요. <b>넥타이</b>가 얼굴에 닿았고, <b>콧수염은 없었어요</b>.”', a: 0,
        who: [['park', '그저께 출근. 넥타이 착용.'], ['choi', '그저께 휴가. 넥타이 착용.'], ['lee', '그저께 출근. 넥타이 안 함.'], ['chair', '그저께 출근. 넥타이 착용.']],
        t: ['그저께 회사에 없던 사람부터 지우자.', '사장님은 넥타이를 맸지만 얼굴을 잘 보자. 코 밑에 뭔가 있다.'] },
    ];
    const el = EL('<div class="sheet"></div>'); root.append(el);
    const show = () => {
      const q = Q[n]; let m = 0; const memo = EL(`<div class="memo" style="display:flex;gap:12px;align-items:center;padding:8px 12px"><div style="flex:1">${q.clue}</div></div>`);
      if (!n) { const c = bite(3, true); c.style.cssText = 'width:96px;height:56px;flex:none;border:2.5px solid var(--ink)'; memo.prepend(c); }
      el.replaceChildren(EL(`<h2>${q.h}</h2>`), memo, EL('<div class="sus scroll"></div>'), EL('<div class="hint" role="status"></div>'));
      q.who.forEach(([k, s, g], i) => { const b = EL(`<button class="s" data-i="${i}"><div><small>${NAME[k]}</small>${s}</div></button>`); b.prepend(face1(k, ['flat', 'smug', 'smile', 'hold'][i])); if (g != null) { const c = bite(g); c.style.cssText = 'width:62px;height:36px'; b.querySelector('small').append(c); } el.querySelector('.sus').append(b); });
      if (n) A.slip(el, 'top:-6px;right:-8px');
      el.querySelector('.sus').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (+b.dataset.i === q.a) { Snd.play('star'); if (n++) A.solve(bad, '경비 아저씨를 문 건 구 부장. 좀비는 생각보다 훨씬 오래전부터 회사에 있었다.'); else { A.say('경비 아저씨였다! 그런데 아저씨는 누구한테?'); show(); } } else { bad++; b.disabled = true; Snd.play('bad'); el.querySelector('.hint').textContent = q.t[Math.min(m++, 1)]; } };
    };
    show();
  },
  human(root, A) {
    const W = ['park', 'choi', 'lee', 'guard', 'wang', 'chair'], z = {}; let bad = 0;
    const el = EL(`<div class="sheet"><h2>좀비를 모두 눌러라</h2><div class="memo" style="padding:8px 12px;font-size:19px"><b>09시</b> 구 부장·한 주임·사장님: 사람 <b>1명</b>\n<b>13시</b> 마 과장·왕 사장·사장님: 사람 <b>1명</b>\n구 부장·마 과장·경비: <b>셋 다 같은 쪽</b>\n한 주임·왕 사장: <b>둘 다 사람일 수는 없음</b>\n사람은 모두 합쳐 <b>2명 이하</b></div><div class="grid6 scroll">${W.map(k => `<button data-k="${k}" aria-pressed="false"><span class="pic"></span>${NAME[k]}<em>사람</em></button>`).join('')}</div><div class="hint" role="status"></div><button class="b go">이걸로 확정</button></div>`);
    root.append(el); A.slip(el, 'top:-6px;right:-8px');
    const paint = k => { const b = el.querySelector(`[data-k=${k}]`); b.querySelector('.pic').replaceChildren(face1(k, z[k] ? 'panic' : 'flat', z[k] ? .85 : 0, 84)); b.querySelector('em').textContent = z[k] ? '좀비' : '사람'; b.classList.toggle('z', !!z[k]); b.setAttribute('aria-pressed', !!z[k]); };
    W.forEach(paint);
    el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { z[b.dataset.k] = !z[b.dataset.k]; Snd.play(z[b.dataset.k] ? 'moan' : 'tap'); paint(b.dataset.k); } });
    el.querySelector('.go').onclick = () => {
      if (W.every(k => !!z[k] === (k !== 'chair'))) return A.solve(bad, '사람은 사장님 단 한 명. 전 직원이 좀비였고, 서로 자기만 그런 줄 알고 숨기고 있었다!');
      Snd.play('bad'); el.querySelector('.hint').textContent = ['구 부장이 사람이라고 해 보자. 그럼 마 과장과 경비도 사람이라 벌써 3명이다. 말이 되나?', '구 부장, 마 과장, 경비는 좀비. 사장님까지 좀비라면 09시와 13시의 사람은 누구여야 할까? 둘 다 사람일 수는 없다.'][Math.min(bad++, 1)];
    };
  },
};
