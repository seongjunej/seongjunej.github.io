'use strict';
const $ = s => document.querySelector(s), stage = $('#stage'), cv = $('#c'), ui = $('#ui'), hud = $('#hud');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const KEY = 'wig_v1';
const save = Object.assign({ stars: {}, best: {}, hair: {}, fails: 0, open: 0, mute: false, done: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
const hairs = () => Object.keys(save.hair).length;
const total = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
const starTxt = n => `<span class="st" aria-label="별 ${n}개"><b>${'★'.repeat(n)}</b>${'★'.repeat(3 - n)}</span>`;
let scale = 1, H = 700, view = { draw() { fillAll(PAPER); } }, game = null, T = 0, shake = 0, token = 0, losses = {};
Snd.mute(save.mute);

function resize() {
  const vw = innerWidth, vh = innerHeight; scale = Math.min(vw / 400, vh / 700); H = Math.min(870, Math.max(700, vh / scale));
  stage.style.height = H + 'px'; stage.style.transform = `scale(${scale}) translate(-50%,-50%)`;
  const p = document.createElement('i'); p.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.append(p);
  const c = getComputedStyle(p), full = H * scale > vh - 2; stage.style.setProperty('--sat', (full ? parseFloat(c.paddingTop) / scale : 0) + 'px'); stage.style.setProperty('--sab', (full ? parseFloat(c.paddingBottom) / scale : 0) + 'px'); p.remove();
  const d = Math.min(3, devicePixelRatio || 1) * scale; cv.width = Math.round(400 * d); cv.height = Math.round(H * d);
  Y0 = -(H - 700) / 2; Y1 = 700 - Y0;
}
addEventListener('resize', resize); resize();

const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  on: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9zM17 8q3 4 0 8"/></svg>', off: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9zM17 9l5 6M22 9l-5 6"/></svg>',
};
function setHud(o = {}) {
  hud.innerHTML = `${o.back ? `<button class="ico" id="bk" aria-label="${o.pause ? '일시정지' : '뒤로'}">${ICON[o.pause ? 'pause' : 'back']}</button>` : '<span style="width:46px"></span>'}<div class="mid">${o.mid ? `<span>${o.mid}</span>` : ''}</div>${o.nomute ? '' : `<button class="ico" id="mu" aria-label="소리 켜고 끄기" aria-pressed="${save.mute}">${ICON[save.mute ? 'off' : 'on']}</button>`}`;
  if (o.back) $('#bk').onclick = () => { Snd.play('tap'); o.back(); };
  if (!o.nomute) $('#mu').onclick = () => { save.mute = !save.mute; store(); Snd.mute(save.mute); $('#mu').innerHTML = ICON[save.mute ? 'off' : 'on']; $('#mu').setAttribute('aria-pressed', save.mute); };
}
let toastT; function toast(s) { $('#toast').innerHTML = `<span>${s}</span>`; $('#toast').style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').style.opacity = 0, 1900); }
const screen = html => { token++; game = null; ui.innerHTML = html; };
const on = (s, f) => { ui.querySelector(s).onclick = () => { Snd.play('tap'); f(); }; };

/* ───────── 시작 화면, 목록 ───────── */
function title() {
  Snd.bgm(true, .19);
  view = {
    draw() {
      fillAll(PAPER); ctx.fillStyle = '#dbe4f3'; for (let y = Math.ceil(Y0 / 32) * 32; y < Y1; y += 32) ctx.fillRect(0, y, W, 1.2);
      const s = Math.sin(T * 1.6), off = Math.max(0, Math.sin(T * .5)) ** 6;
      txt('회장님의', 200, 196, 82, { big: 1 }); txt('가발', 200, 292, 112, { big: 1 });
      wig(200 + s * 10 + off * 50, 112 - off * 24, 1.45, { eyes: 'open', look: s, rot: s * .07, legs: off > .1 ? T : 0 });
      person('chair', 98, 436, 1.02, 'cry', { rot: -.05 }); person('me', 294, 442, 1.12, 'panic', { look: -1, rot: .04 });
      txt('내 머리…', 96, 372, 25, { rot: -.08 });
    },
  };
  const cont = save.open > 0 || save.done;
  screen(`<div class="bottom"><button class="b go" id="go">${save.done ? '다시 출근하기' : cont ? `이어서 하기 (${MISSIONS[Math.min(save.open, 9)].time})` : '출근하기'}</button>${cont ? `<button class="b" id="map">업무 일지 (별 ${total()}/30, 머리카락 ${hairs()}/10)</button>` : ''}</div>`);
  setHud(); on('#go', () => save.done ? map() : mission(save.open)); if (cont) on('#map', map);
}
function map() {
  Snd.bgm(true, .19); view = { draw() { fillAll(PAPER); } };
  screen(`<div class="full"><h1>오늘의 업무 일지</h1><div class="dim">별 ${total()}/30 · 흘린 머리카락 ${hairs()}/10</div><ol class="list scroll">${MISSIONS.map((m, i) => {
    const open = i <= save.open; return `<li><button class="b it ${open ? '' : 'lock'} ${i === save.open && !save.done ? 'cur' : ''}" data-i="${i}" ${open ? '' : 'disabled'}><span>${m.time}</span><span>${open ? m.title : '???'}<small>${m.kind}${save.hair[m.id] ? ' · 머리카락 획득' : ''}</small></span>${m.id in save.stars ? starTxt(save.stars[m.id]) : ''}</button></li>`;
  }).join('')}</ol>${save.done ? '<button class="b go" id="fin">결과 카드 보기</button>' : ''}</div>`);
  setHud({ back: title }); ui.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Snd.play('tap'); mission(+b.dataset.i); });
  if (save.done) on('#fin', result); ui.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
}

/* ───────── 이야기 ───────── */
function drawScene(sc, who, age) {
  if (!sc) return; BG[sc[0]](T, 0);
  for (const a of sc[1]) {
    const hop = a[0] === who && !calm ? Math.abs(Math.sin(Math.min(age, .5) * TAU)) * 12 : 0, [k, x, y, s, m, o] = a;
    if (k === 'wig') { const q = m || {}; wig(x, y - hop, s, { ...q, legs: q.legs ? T : null, arms: q.arms ? T : null }); }
    else if (k === 'pigeon') pigeon(x, y, 0);
    else if (k === 'book') { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-.06); rect(-62, -82, 124, 164, { fill: RED }); rect(-46, -62, 92, 70, { fill: '#fff' }); txt('회장님', 0, -42, 25, { big: 1 }); txt('사용 설명서', 0, -14, 17, { big: 1 }); wig(0, 46, .5); ctx.restore(); }
    else person(k, x, y - hop, s, m, o);
  }
}
function story(lines, done) {
  let i = -1, sc = null, age = 0, shown = 0, full = '', acc = 0; const my = {};
  screen(`<button id="dlg" aria-live="polite"><div class="box"><span class="who"></span><span class="tx"></span><span class="nx">톡 눌러 계속 ▶</span></div></button><button class="b skip" id="sk">건너뛰기</button>`);
  setHud({ nomute: true, back: map });
  const tx = ui.querySelector('.tx'), who = ui.querySelector('.who');
  view = { draw() { drawScene(sc, lines[i] && lines[i][0], age); }, tick(dt) { age += dt; if (shown < full.length) { acc += dt * 42; const n = Math.min(full.length, Math.floor(acc)); if (n > shown) { shown = n; tx.textContent = full.slice(0, n); if (n % 3 === 0) Snd.play('type'); } } } };
  const next = () => {
    if (my.end) return; if (i >= 0 && shown < full.length) { shown = full.length; tx.textContent = full; return; }
    if (++i >= lines.length) { my.end = 1; return done(); }
    const l = lines[i]; if (l[2]) sc = l[2]; full = l[1]; shown = 0; acc = 0; age = 0; tx.textContent = ''; who.textContent = NAME[l[0]]; who.style.display = l[0] === 'n' ? 'none' : ''; tx.className = 'tx' + (l[0] === 'n' ? ' nar' : '');
  };
  $('#dlg').onclick = next; on('#sk', () => { if (!my.end) { my.end = 1; done(); } }); next();
}

/* ───────── 미션 진행 ───────── */
function mission(i) { Snd.bgm(true, .21); story(MISSIONS[i].story, () => intro(i)); }
function intro(i) {
  const m = MISSIONS[i], keep = view, easy = !m.puzzle && (losses[m.id] || 0) >= 3;
  screen(`<div class="veil"></div><div class="card"><div class="dim">${m.time} · 미션 ${i + 1}/10 · ${m.kind}</div><h2>${m.title}</h2><p>${m.how}</p><p class="tag">${m.tag}</p><button class="b go" id="go">시작!</button>${easy ? '<button class="b" id="ez">살살 하기 (별 2개까지)</button>' : ''}</div>`);
  view = { draw: keep.draw, tick() { } }; setHud({ back: map });
  on('#go', () => play(i, 1)); if (easy) on('#ez', () => play(i, .72));
}
function gotHair(id) { if (save.hair[id]) return; save.hair[id] = 1; store(); Snd.play('hair'); toast(hairs() === 10 ? '머리카락 10/10. 가발이 이쪽을 본다…' : `회장님 머리카락 발견! ${hairs()}/10`); }

function play(i, ease) {
  const m = MISSIONS[i]; Snd.bgm(true, i === 9 ? .15 : .175);
  if (m.puzzle) {
    view = { draw() { fillAll(PAPER); } }; screen('<div class="full pz"></div>'); setHud({ back: map, mid: m.title });
    PUZZLES[m.puzzle](ui.querySelector('.pz'), {
      say: toast,
      hair(el, css) { if (save.hair[m.id]) return; const b = EL(`<button class="pzh" style="${css}" aria-label="머리카락 줍기"></button>`); b.append(mini(46, 46, () => strand(23, 23, .3))); b.onclick = e => { e.stopPropagation(); gotHair(m.id); b.remove(); }; el.append(b); },
      solve(bad, why) { Snd.play('win'); win(i, Math.max(40, 100 - bad * 25), 1, why); },
    }); return;
  }
  screen(''); const my = token;
  const g = { m, i, ease, run: true, over: false, t: 0, held: new Set(), hair: !save.hair[m.id] };
  const end = f => { if (g.over) return; g.over = true; Snd.bgm(false); setTimeout(() => { if (token === my) f(); }, 850); };
  const A = { ease, say: toast, shake(v) { if (!calm) shake = v; },
    win(s) { if (g.over) return; Snd.play('win'); g.end = '통과!'; end(() => win(i, s, ease)); },
    lose(k) { if (g.over) return; g.end = '들켰다!'; if (k === 'sleep') g.end = '쿨…'; if (k === 'drop') g.end = '툭.'; if (k === 'late') g.end = '꿀꺽.'; end(() => fail(i, ease, k)); } };
  g.o = m.make(A); game = g; setHud({ back: pause, pause: true, mid: m.title });
  view = { tick(dt) { if (g.run && !g.over) { g.t += dt; g.o.update(dt); } }, draw() { g.o.draw(); if (hairOn(g)) strand(m.hair[0], m.hair[1], T); if (g.over) txt(g.end, 200, 350, 78, { big: 1, out: HL, outw: 22, rot: -.06 }); } };
}
const letGo = g => { for (const h of g.held) g.o.up && g.o.up(h); g.held.clear(); g.o.arrow && g.o.arrow(0); };
const hairOn = g => g.hair && !g.over && g.t > g.m.hair[2];
function pause() {
  const g = game; if (!g || g.over || !g.run) return; g.run = false; letGo(g); Snd.bgm(false);
  ui.innerHTML = '<div class="veil"></div><div class="card"><h2>잠깐 화장실</h2><p>아무도 안 봤습니다.</p><button class="b go" id="re">자리로 돌아가기</button><div class="row"><button class="b" id="ag">처음부터</button><button class="b" id="mp">업무 일지</button></div></div>';
  on('#re', () => { ui.innerHTML = ''; g.run = true; Snd.bgm(true, .175); }); on('#ag', () => play(g.i, g.ease)); on('#mp', map);
}
function win(i, score, ease, why) {
  const m = MISSIONS[i], keep = view, n = Math.min(ease < 1 ? 2 : 3, score >= 90 ? 3 : score >= 60 ? 2 : 1), best = score > (save.best[m.id] || 0);
  losses[m.id] = 0; save.stars[m.id] = Math.max(save.stars[m.id] || 0, n); if (best) save.best[m.id] = score; save.open = Math.max(save.open, Math.min(9, i + 1)); store();
  const msg = why || (n === 3 ? '완벽하게 태연했다.' : n === 2 ? '살짝 이상했지만 넘어갔다.' : '다들 봤지만 모른 척해 줬다.');
  screen(`<div class="veil"></div><div class="card"><h2>${m.title} 해결</h2><div class="stars" aria-label="별 ${n}개">${[1, 2, 3].map(k => `<i class="${k <= n ? 'on' : ''}">★</i>`).join('')}</div><p>${msg}</p><p class="dim">태연함 ${score}% · 최고 ${save.best[m.id]}%${save.hair[m.id] ? '' : '<br>어딘가 머리카락이 남아 있다'}</p><button class="b go" id="nx">${i === 9 ? '결말 보기' : '다음 업무'}</button><button class="b" id="ag">다시 하기</button></div>`);
  view = { draw: keep.draw }; setHud({ back: map }); for (let k = 0; k < n; k++) setTimeout(() => Snd.play('star'), 120 + k * 220);
  on('#ag', () => play(i, ease));
  on('#nx', () => { const go = () => i === 9 ? final() : mission(i + 1); m.after ? story(m.after, go) : go(); });
}
function fail(i, ease, k) {
  const m = MISSIONS[i]; save.fails++; losses[m.id] = (losses[m.id] || 0) + 1; store(); Snd.play('lose');
  const f = Array.isArray(m.fails) ? m.fails : m.fails[k] || m.fails.x, a = f[save.fails % f.length], keep = view;
  screen(`<div class="veil"></div><div class="news"><div class="mast"><b>가발일보</b><span>제${save.fails}호 · ${m.time}</span></div><h2>${a[0]}</h2><div>${a[1]}</div></div><div class="bottom"><button class="b go" id="ag">없던 일로 하기 (다시)</button><div class="row">${losses[m.id] >= 3 ? '<button class="b" id="ez">살살 하기</button>' : ''}<button class="b" id="mp">업무 일지</button></div></div>`);
  ui.querySelector('.news').append(mini(328, 130, () => { rect(2, 2, 324, 126, { fill: '#c4cde8' }); person('me', 164, 74, 1.05, 'cry'); person('park', 60, 88, .8, 'angry', { look: 1 }); person('choi', 268, 88, .8, 'shock', { look: -1 }); rect(132, 60, 64, 18, { fill: INK }); }));
  view = { draw: keep.draw }; setHud({ back: map }); on('#ag', () => play(i, ease)); on('#mp', map); if (losses[m.id] >= 3) on('#ez', () => play(i, .72));
}

/* ───────── 결말 ───────── */
function final() {
  if (hairs() < 10) return ending('normal');
  view = { draw() { drawScene(['stage', [['chair', 110, 380, 1.3, 'sleep'], ['wig', 290, 340, 1.6, { eyes: 'open' }]]], '', 0); } };
  screen('<div class="bottom"><div class="memo">머리카락 열 가닥을 모두 모았다. 가발이 조용히 나를 바라본다.</div><button class="b go" id="a">가발을 놓아준다</button><button class="b" id="b">그래도 씌운다</button></div>');
  setHud(); on('#a', () => ending('secret')); on('#b', () => ending('normal'));
}
function ending(k) { Snd.bgm(true, .23); story(ENDING[k], () => { save.done = true; save.end = k === 'secret' || save.end === 'secret' ? 'secret' : 'normal'; save.last = k; store(); result(); }); }
function drawCard() {
  fillAll('#ffe245'); rect(18, 18, 364, 464, { fill: '#fff', w: 4 }); const t = TITLES.find(q => total() >= q[0]);
  txt('회장님의 가발', 200, 54, 27, { big: 1 }); txt('나는', 200, 92, 24);
  txt(t[1], 200, 132, 36, { big: 1, c: RED }); txt(t[2], 200, 172, 21);
  person('me', 200, 292, 1.35, total() >= 25 ? 'smug' : total() >= 12 ? 'hold' : 'cry', { len: 62 }); if (save.last === 'normal') wig(200, 248, 1.15, { eyes: 'happy' });
  ctx.fillStyle = '#fff'; ctx.fillRect(24, 372, 352, 104); line(24, 372, 376, 372);
  txt(`별 ${total()}/30`, 74, 398, 23); txt(`머리카락 ${hairs()}/10`, 200, 398, 23); txt(`들킴 ${save.fails}번`, 328, 398, 23);
  txt(save.last === 'secret' ? '숨은 결말: 가발의 퇴사' : '결말: 예비 받침대 8대', 200, 430, 24); txt('seongjunej.github.io/wig', 200, 460, 18);
}
function result() {
  Snd.bgm(true, .19); view = { draw() { fillAll(PAPER); } };
  screen(`<div class="full" style="align-items:center;gap:14px"><div id="cd" style="width:304px;height:380px"></div><p style="text-align:center">${save.end === 'secret' ? '가발은 자유가 되었습니다.' : hairs() === 10 ? '머리카락이 다 모였다. 마지막 미션에서 다른 선택을 할 수 있다.' : `흘린 머리카락 10가닥을 다 모으면 다른 결말이 열립니다.`}</p><div style="display:grid;gap:10px;width:100%;margin-top:auto"><button class="b go" id="sh">결과 카드 자랑하기</button><div class="row"><button class="b" id="mp">업무 일지</button><button class="b" id="rs">새로 입사</button></div></div></div>`);
  const c = mini(400, 500, () => { const a = Y0, b = Y1; Y0 = 0; Y1 = 500; drawCard(); Y0 = a; Y1 = b; }); c.style.cssText = 'width:100%;height:100%;transform:rotate(-1.5deg)'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', '결과 카드'); $('#cd').append(c); setHud({ back: title });
  const data = new Promise(r => c.toBlob(r, 'image/png'));
  on('#sh', async () => {
    const b = await data, f = new File([b], 'wig-result.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: '회장님의 가발 https://seongjunej.github.io/wig/' }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('결과 카드를 저장했습니다');
  });
  on('#mp', map);
  let sure = false; on('#rs', () => { if (!sure) { sure = true; $('#rs').textContent = '정말 다 지울까요?'; return; } Object.assign(save, { stars: {}, best: {}, hair: {}, fails: 0, open: 0, done: false, end: null, last: null }); losses = {}; store(); title(); });
}

/* ───────── 입력 ───────── */
const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 400, (e.clientY - r.top) / r.height * H + Y0]; };
addEventListener('pointerdown', () => Snd.init(), true); addEventListener('pointerup', () => Snd.init(), true); addEventListener('keydown', () => Snd.init(), true);
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); const g = game; if (!g || !g.run || g.over) return; const [x, y] = at(e);
  if (hairOn(g) && Math.hypot(x - g.m.hair[0], y - g.m.hair[1]) < 32) { g.hair = false; gotHair(g.m.id); return; }
  try { cv.setPointerCapture(e.pointerId); } catch { } g.held.add(e.pointerId); g.o.down(x, y, e.pointerId);
});
const up = e => { const g = game; if (g && g.held.delete(e.pointerId)) g.o.up && g.o.up(e.pointerId); };
cv.addEventListener('pointermove', e => { const g = game; if (g && g.run && !g.over && g.o.move && g.held.has(e.pointerId)) { const [x, y] = at(e); g.o.move(x, y, e.pointerId); } });
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
document.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  const g = game; if (e.key === 'Escape' && g) return pause(); if (!g || !g.run || g.over || e.repeat) { if (g && g.run && e.code === 'Space') e.preventDefault(); return; }
  if (g.o.arrow && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); return g.o.arrow(e.key === 'ArrowLeft' ? -1 : 1); }
  if (e.code === 'Space') { e.preventDefault(); document.activeElement?.blur?.(); if (g.o.move) return; g.held.add('kb'); g.o.down(200, 520, 'kb'); }
});
addEventListener('keyup', e => { const g = game; if (!g) return; if (g.o.arrow && /^Arrow(Left|Right)$/.test(e.key)) g.o.arrow(0); if (e.code === 'Space' && g.held.delete('kb')) { e.preventDefault(); g.o.up && g.o.up('kb'); } });
document.addEventListener('visibilitychange', () => { Snd.pause(document.hidden); if (document.hidden) pause(); });

/* ───────── 그리기 루프 ───────── */
let last = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; T += dt; boil = calm ? 0 : Math.floor(T * 5) % 7;
  const v = view; if (v.tick) v.tick(dt);
  const k = cv.width / 400; ctx = cv.getContext('2d'); ctx.setTransform(k, 0, 0, k, 0, -Y0 * k); seq = 0;
  if (shake > .4) { ctx.translate(rand(-shake, shake), rand(-shake, shake)); shake *= .86; }
  view.draw(); requestAnimationFrame(frame);
}
const boot = () => { title(); requestAnimationFrame(frame); };
Promise.race([Promise.all([document.fonts.load('700 20px Gaegu', '가'), document.fonts.load('20px BHS', '가')]), new Promise(r => setTimeout(r, 2500))]).then(boot, boot);
