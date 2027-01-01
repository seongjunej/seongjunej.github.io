'use strict';
const $ = s => document.querySelector(s), stage = $('#stage'), cv = $('#c'), ui = $('#ui'), hud = $('#hud');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const KEY = 'zombie_v1';
const save = Object.assign({ stars: {}, best: {}, slip: {}, fails: 0, mute: false, done: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };
const slips = () => Object.keys(save.slip).length;
const nextUp = () => { const i = MISSIONS.findIndex(m => !(m.id in save.stars)); return i < 0 ? 9 : i; };
const total = () => Object.values(save.stars).reduce((a, b) => a + b, 0);
const starTxt = n => `<span class="st" aria-label="별 ${n}개"><b>${'★'.repeat(n)}</b>${'★'.repeat(3 - n)}</span>`;
let scale = 1, H = 700, view = { draw() { fillAll(PAPER); } }, game = null, T = 0, shake = 0, token = 0;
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
      fillAll(PAPER); ctx.fillStyle = '#f6e0d6'; for (let y = Math.ceil(Y0 / 32) * 32; y < Y1; y += 32) ctx.fillRect(0, y, W, 1.2);
      const c = T % 9, fall = c > 6 ? clamp((c - 6) * 2.2, 0, 1) : 0, back = c > 8.2 ? 1 - (c - 8.2) / .8 : 1, f = fall * back;
[...'오늘몸이좀'].forEach((q, i) => txt(q, [58, 122, 204, 268, 348][i], 150, 64, { big: 1 }));
      [...'이상한데'].forEach((q, i) => txt(q, 74 + i * 84, 250 + (i === 2 ? f * 34 : 0), 92, { big: 1, rot: i === 2 ? f * .5 : 0, c: i === 1 ? RED : INK })); 
      zom = 0; made = false; person('me', 200, 408 + (f ? f * 3 : 0), 1.5, f ? 'shock' : 'flat', { headRot: f * .7, len: 320 });
      noodle([[132, 500], [104, 548], [92, 590]], 20); hand(92, 594, 16); noodle([[268, 500], [308, 470], [320, 420 + Math.sin(T * 5) * 8]], 20); if (f) circ(320, 416, 11, 6, { fill: SKIN }); bigHand(320 + f * 24, 402 + Math.sin(T * 5) * 8 * (1 - f) + f * 190, f * 2, 1.05);
      txt(f ? '……?' : '안녕하세요!', 320, 352, 25, { rot: .06 });
    },
  };
  const cont = total() > 0 || save.done;
  screen(`<div class="bottom"><button class="b go" id="go">${save.done ? '다시 출근하기' : cont ? `이어서 하기 (${MISSIONS[nextUp()].time})` : '출근하기'}</button><button class="b" id="map">미션 골라서 하기 (별 ${total()}/30)</button></div>`);
  setHud(); on('#go', () => save.done ? map() : mission(nextUp())); on('#map', map);
}
function map() {
  Snd.bgm(true, .19); view = { draw() { fillAll(PAPER); } };
  screen(`<div class="full"><h1>오늘의 업무 일지</h1><div class="dim">별 ${total()}/30 · 종이 조각 ${slips()}/10</div><ol class="list scroll">${MISSIONS.map((m, i) => {
    return `<li><button class="b it ${i === nextUp() && !save.done ? 'cur' : ''}" data-i="${i}"><span>${m.time}</span><span>${m.title}<small>${m.kind}${save.slip[m.id] ? ' · 종이 조각 획득' : ''}</small></span>${m.id in save.stars ? starTxt(save.stars[m.id]) : ''}</button></li>`;
  }).join('')}</ol>${save.done ? '<button class="b go" id="fin">결과 카드 보기</button>' : ''}</div>`);
  setHud({ back: title }); ui.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { Snd.play('tap'); mission(+b.dataset.i); });
  if (save.done) on('#fin', result); ui.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
}

/* ───────── 이야기 ───────── */
function drawScene(sc, who, age) {
  if (!sc) return; BG[sc[0]](T, 0);
  for (const [k, x, y, s, m, o] of sc[1]) {
    const hop = k === who && !calm ? Math.abs(Math.sin(Math.min(age, .5) * TAU)) * 12 : 0;
    if (k === 'hand') { noodle([[x, y + 60 * s], [x + Math.sin(T * 6) * 8, y + 30 * s], [x, y]], 16 * s); bigHand(x, y - 6 * s, Math.sin(T * 6) * .15, s); }
    else if (k === 'coffin') { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); poly([[-60, -110], [60, -110], [92, -50], [62, 110], [-62, 110], [-92, -50]], { fill: WOOD, close: true, w: 5 }); poly([[-48, -96], [48, -96], [76, -48], [50, 98], [-50, 98], [-76, -48]], { fill: PINK, close: true }); person('me', 0, -40, .95, 'smile', { len: 120 }); ctx.restore(); }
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
const body = i => { zom = MISSIONS[i].zom; made = !!MISSIONS[i].made; };
function mission(i) { body(i); Snd.bgm(true, .21); story(MISSIONS[i].story, () => intro(i)); }
function intro(i) {
  const m = MISSIONS[i], keep = view, easy = !m.puzzle;
  screen(`<div class="veil"></div><div class="card"><div class="dim">${m.time} · 미션 ${i + 1}/10 · ${m.kind}</div><h2>${m.title}</h2><p>${m.how}</p><p class="tag">${m.tag}</p><button class="b go" id="go">시작!</button>${easy ? '<button class="b" id="ez">살살 하기 (별 2개까지)</button>' : ''}</div>`);
  view = { draw: keep.draw, tick() { } }; setHud({ back: map });
  on('#go', () => play(i, m.hard || 1)); if (easy) on('#ez', () => play(i, 1));
}
function gotSlip(id) { if (save.slip[id]) return; save.slip[id] = 1; store(); Snd.play('hair'); toast(slips() === 10 ? '연차 신청서 10/10 완성! 언제 내지?' : slips() === 1 ? '찢어진 종이 조각 1/10. …연차 신청서?' : `연차 신청서 조각 ${slips()}/10`); }

function play(i, ease) {
  const m = MISSIONS[i]; body(i); Snd.bgm(true, i === 9 ? .15 : .185);
  if (m.puzzle) {
    view = { draw() { fillAll(PAPER); } }; screen('<div class="full pz"></div>'); setHud({ back: map, mid: m.title });
    PUZZLES[m.puzzle](ui.querySelector('.pz'), {
      say: toast,
      slip(el, css) { if (save.slip[m.id]) return; const b = EL(`<button class="pzh" style="${css}" aria-label="종이 조각 줍기"></button>`); b.append(mini(46, 46, () => slip(23, 23, .3))); b.onclick = e => { e.stopPropagation(); gotSlip(m.id); b.remove(); }; el.append(b); },
      solve(bad, why) { Snd.play('win'); win(i, Math.max(40, 100 - bad * 25), 1, why); },
    }); return;
  }
  screen(''); const my = token;
  const g = { m, i, ease, run: true, over: false, t: 0, wait: true, held: new Set(), slip: !save.slip[m.id] };
  const end = f => { if (g.over) return; g.over = true; Snd.bgm(false); setTimeout(() => { if (token === my) f(); }, 850); };
  const A = { ease, say: toast, shake(v) { if (!calm) shake = v; },
    win(s) { if (g.over) return; Snd.play('win'); g.end = '통과!'; end(() => win(i, s, ease)); },
    lose(k) { if (g.over) return; g.end = '들켰다!'; if (k === 'late') g.end = '늦었다!'; if (k === 'fall') g.end = '철퍼덕'; if (k === 'poke') g.end = '에취!'; end(() => fail(i, ease, k)); } };
  g.o = m.make(A); game = g; setHud({ back: pause, pause: true, mid: m.title });
  view = { tick(dt) { if (g.run && !g.over && !g.wait) { g.t += dt; g.o.update(dt); } }, draw() { g.o.draw(); if (g.wait) demoFinger(m.demo, T); if (slipOn(g)) slip(m.slip[0], m.slip[1], T); if (g.over) txt(g.end, 200, 350, 78, { big: 1, out: HL, outw: 22, rot: -.06 }); } };
}
const letGo = g => { for (const h of g.held) g.o.up && g.o.up(h); g.held.clear(); g.o.arrow && g.o.arrow(0); };
const slipOn = g => g.slip && !g.over && g.t > g.m.slip[2];
function pause() {
  const g = game; if (!g || g.over || !g.run) return; g.run = false; letGo(g); Snd.bgm(false);
  ui.innerHTML = '<div class="veil"></div><div class="card"><h2>잠깐 화장실</h2><p>빠진 부위가 없는지 확인하세요.</p><button class="b go" id="re">자리로 돌아가기</button><div class="row"><button class="b" id="ag">처음부터</button><button class="b" id="mp">업무 일지</button></div></div>';
  on('#re', () => { ui.innerHTML = ''; g.run = true; Snd.bgm(true, .175); }); on('#ag', () => play(g.i, g.ease)); on('#mp', map);
}
function win(i, score, ease, why) {
  const m = MISSIONS[i], keep = view, n = Math.min(ease === 1 && m.hard ? 2 : 3, score >= 90 ? 3 : score >= 60 ? 2 : 1), best = score > (save.best[m.id] || 0);
  save.stars[m.id] = Math.max(save.stars[m.id] || 0, n); if (best) save.best[m.id] = score; store();
  const msg = why || (n === 3 ? '완벽하게 멀쩡해 보였다.' : n === 2 ? '살짝 이상했지만 넘어갔다.' : '다들 봤지만 모른 척해 줬다.');
  screen(`<div class="veil"></div><div class="card"><h2>${m.title} 해결</h2><div class="stars" aria-label="별 ${n}개">${[1, 2, 3].map(k => `<i class="${k <= n ? 'on' : ''}">★</i>`).join('')}</div><p>${msg}</p><p class="dim">사람인 척 ${score}% · 최고 ${save.best[m.id]}%${save.slip[m.id] ? '' : '<br>어딘가 종이 조각이 남아 있다'}</p><button class="b go" id="nx">${i === 9 ? '결말 보기' : '다음 업무'}</button><button class="b" id="ag">다시 하기</button></div>`);
  view = { draw: keep.draw }; setHud({ back: map }); for (let k = 0; k < n; k++) setTimeout(() => Snd.play('star'), 120 + k * 220);
  on('#ag', () => play(i, ease));
  on('#nx', () => { const go = () => i === 9 ? final() : mission(i + 1); m.after ? story(m.after, go) : go(); });
}
function fail(i, ease, k) {
  const m = MISSIONS[i]; save.fails++; store(); Snd.play('lose');
  const f = Array.isArray(m.fails) ? m.fails : m.fails[k] || m.fails.x, a = f[save.fails % f.length], keep = view, box = FAILBOX[i < 3 ? 0 : i < 5 ? 1 : 2];
  screen(`<div class="veil"></div><div class="news" style="background:${box[1]}"><div class="mast"><b>${box[0]}</b><span>${m.time}</span></div><h2>${a[0]}</h2><div>${a[1]}</div><div class="dim">${box[2]}</div></div><div class="bottom"><button class="b go" id="ag">아닌 척 다시 하기</button><div class="row"><button class="b" id="ez">살살 하기</button><button class="b" id="nx">${i < 9 ? '다음 미션으로' : '업무 일지'}</button></div></div>`);
  ui.querySelector('.news').append(mini(328, 130, () => { rect(2, 2, 324, 126, { fill: '#f6dfd3' }); person('me', 164, 74, 1.05, 'cry'); person('park', 60, 88, .8, 'angry', { look: 1 }); person('choi', 268, 88, .8, 'shock', { look: -1 }); }));
  view = { draw: keep.draw }; setHud({ back: map }); on('#ag', () => play(i, ease)); on('#nx', () => i < 9 ? mission(i + 1) : map()); on('#ez', () => play(i, 1));
}

/* ───────── 결말 ───────── */
function final() {
  if (slips() < 10) return ending('normal');
  view = { draw() { drawScene(['food', [['chair', 200, 300, 1.4, 'smile', { len: 200 }]]], '', 0); } };
  screen('<div class="bottom"><div class="memo">조각 10장이 모여 <b>연차 신청서</b>가 완성됐다. 사장님이 바로 앞에 있다.</div><button class="b go" id="a">연차를 낸다</button><button class="b" id="b">그냥 건배한다</button></div>');
  setHud(); on('#a', () => ending('secret')); on('#b', () => ending('normal'));
}
function ending(k) { Snd.bgm(true, .23); story(ENDING[k], () => { save.done = true; save.end = k === 'secret' || save.end === 'secret' ? 'secret' : 'normal'; save.last = k; store(); result(); }); }
function drawCard() {
  fillAll(HL); rect(18, 18, 364, 464, { fill: '#fff', w: 4 }); const t = TITLES.find(q => total() >= q[0]); zom = 1; made = false;
  txt('오늘 몸이 좀 이상한데', 200, 52, 25, { big: 1 }); txt(t[1], 200, 104, 31, { big: 1, c: RED }); txt(t[2], 200, 142, 21);
  person('me', 200, 262, 1.4, total() >= 25 ? 'smug' : total() >= 12 ? 'smile' : 'cry', { len: 80, headRot: .16 }); noodle([[262, 344], [318, 330], [322, 292]], 20); circ(322, 288, 11, 6, { fill: ZOM }); bigHand(334, 238, .4, 1.05);
  ctx.fillStyle = '#fff'; ctx.fillRect(24, 372, 352, 104); line(24, 372, 376, 372);
  txt(`별 ${total()}/30`, 74, 398, 23); txt(`연차 조각 ${slips()}/10`, 200, 398, 23); txt(`들킴 ${save.fails}번`, 328, 398, 23);
  txt(save.last === 'secret' ? '숨은 결말: 첫 연차, 사유 사망' : '결말: 죽어도 출근', 200, 430, 24); txt('seongjunej.github.io/zombie', 200, 460, 18);
}
function result() {
  Snd.bgm(true, .19); view = { draw() { fillAll(PAPER); } };
  screen(`<div class="full" style="align-items:center;gap:14px"><div id="cd" style="width:304px;height:380px"></div><p style="text-align:center">${save.end === 'secret' ? '드디어 쉽니다. 편히.' : slips() === 10 ? '연차 신청서가 완성됐다. 마지막 미션에서 다른 선택을 할 수 있다.' : `미션마다 숨은 종이 조각 10장을 다 모으면 다른 결말이 열립니다.`}</p><div style="display:grid;gap:10px;width:100%;margin-top:auto"><button class="b go" id="sh">결과 카드 자랑하기</button><div class="row"><button class="b" id="mp">업무 일지</button><button class="b" id="rs">새로 입사</button></div></div></div>`);
  const c = mini(400, 500, () => { const a = Y0, b = Y1; Y0 = 0; Y1 = 500; drawCard(); Y0 = a; Y1 = b; }); c.style.cssText = 'width:100%;height:100%;transform:rotate(-1.5deg)'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', '결과 카드'); $('#cd').append(c); setHud({ back: title });
  const data = new Promise(r => c.toBlob(r, 'image/png'));
  on('#sh', async () => {
    const b = await data, f = new File([b], 'zombie-result.png', { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: '오늘 몸이 좀 이상한데 https://seongjunej.github.io/zombie/' }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('결과 카드를 저장했습니다');
  });
  on('#mp', map);
  let sure = false; on('#rs', () => { if (!sure) { sure = true; $('#rs').textContent = '정말 다 지울까요?'; return; } Object.assign(save, { stars: {}, best: {}, slip: {}, fails: 0, done: false, end: null, last: null }); store(); title(); });
}

/* ───────── 입력 ───────── */
const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 400, (e.clientY - r.top) / r.height * H + Y0]; };
addEventListener('pointerdown', () => Snd.init(), true); addEventListener('pointerup', () => Snd.init(), true); addEventListener('keydown', () => Snd.init(), true);
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); const g = game; if (!g || !g.run || g.over) return; g.wait = false; const [x, y] = at(e);
  if (slipOn(g) && Math.hypot(x - g.m.slip[0], y - g.m.slip[1]) < 32) { g.slip = false; gotSlip(g.m.id); return; }
  try { cv.setPointerCapture(e.pointerId); } catch { } g.held.add(e.pointerId); g.o.down(x, y, e.pointerId);
});
const up = e => { const g = game; if (g && g.held.delete(e.pointerId)) g.o.up && g.o.up(e.pointerId); };
cv.addEventListener('pointermove', e => { const g = game; if (g && g.run && !g.over && g.o.move && g.held.has(e.pointerId)) { const [x, y] = at(e); g.o.move(x, y, e.pointerId); } });
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
document.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  const g = game; if (e.key === 'Escape' && g) return pause(); if (!g || !g.run || g.over || e.repeat) { if (g && g.run && e.code === 'Space') e.preventDefault(); return; }
  if (g.o.arrow && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); return g.o.arrow(e.key === 'ArrowLeft' ? -1 : 1); }
  if (e.code === 'Space') { e.preventDefault(); document.activeElement?.blur?.(); if (g.o.move) return; g.wait = false; g.held.add('kb'); g.o.down(200, 520, 'kb'); }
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
