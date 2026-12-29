'use strict';
/* 모든 소리는 코드로 만든다 (음원 파일 없음) */
const Snd = (() => {
  let ac, out, music, noiseBuf, timer, step = 0, next = 0, muted = false, tempo = 0.19, on = false;
  function init() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); out = ac.createGain(); out.gain.value = muted ? 0 : .8; out.connect(ac.destination);
    music = ac.createGain(); music.gain.value = .32; music.connect(out);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    timer = setInterval(sched, 60);
  }
  function tone(f, t, len, type = 'triangle', v = .25, f2, dst) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    o.connect(g).connect(dst || out); o.start(t); o.stop(t + len + .02);
  }
  function noise(t, len, freq, v = .25, q = 1, dst) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    s.connect(f).connect(g).connect(dst || out); s.start(t, Math.random() * .5); s.stop(t + len + .02);
  }
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const BASS = [33, 0, 0, 40, 33, 0, 39, 0, 32, 0, 0, 39, 32, 0, 38, 0];
  const MEL = [57, 0, 0, 60, 0, 64, 63, 0, 0, 60, 0, 0, 56, 0, 0, 0, 57, 0, 0, 60, 0, 65, 64, 0, 0, 63, 0, 60, 59, 0, 0, 0];
  function sched() {
    if (!on || muted || ac.state !== 'running') { next = 0; return; }
    if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .22) {
      const b = BASS[step % 16], m = MEL[step % 32];
      if (b) tone(hz(b), next, .2, 'triangle', .5, null, music);
      if (m && step % 128 < 96) tone(hz(m), next, .13, 'square', .11, null, music);
      if (step % 4 === 2) noise(next, .05, 5200, .16, 1, music);
      if (step % 8 === 4) noise(next, .09, 1500, .22, 1, music);
      step++; next += tempo * (step % 2 ? 1.12 : .88);
    }
  }
  const F = {
    creak: t => tone(rand(130, 190), t, .09, 'sawtooth', .13, 95),
    plop: t => { tone(700, t, .07, 'sine', .4, 180); tone(260, t + .08, .1, 'sine', .3, 520); },
    moan: t => { tone(140, t, .7, 'sawtooth', .13, 88); tone(212, t, .7, 'sawtooth', .06, 130); },
    va: t => { tone(196, t, .3, 'sawtooth', .13, 180); tone(784, t, .24, 'sine', .1); }, vi: t => { tone(262, t, .26, 'sawtooth', .11, 250); tone(2300, t, .2, 'sine', .04); }, vo: t => { tone(175, t, .3, 'triangle', .3, 160); }, vu: t => { tone(147, t, .3, 'triangle', .3, 140); },
    brush: t => noise(t, .05, 3800, .12, 1),
    tap: t => tone(520, t, .06, 'triangle', .2, 700),
    pop: t => { tone(300, t, .1, 'sine', .4, 900); },
    bonk: t => { tone(240, t, .16, 'square', .16, 70); noise(t, .06, 900, .3); },
    bad: t => { tone(190, t, .28, 'sawtooth', .2, 90); },
    ding: t => { tone(1319, t, .5, 'sine', .3); tone(1047, t + .22, .7, 'sine', .3); },
    ring: t => { for (let i = 0; i < 6; i++) tone(i % 2 ? 980 : 784, t + i * .17, .15, 'square', .13); },
    ah: t => { tone(330, t, .4, 'sawtooth', .07, 520); },
    choo: t => { noise(t, .5, 1700, .8, .6); tone(500, t, .3, 'sawtooth', .13, 110); },
    fart: t => { const k = rand(70, 120); for (let i = 0; i < 6; i++) tone(k * rand(.8, 1.25), t + i * .034, .045, 'sawtooth', .22, k * .7); noise(t, .2, 260, .3, 2); },
    boom: t => { for (let i = 0; i < 26; i++) tone(rand(45, 110), t + i * .045, .07, 'sawtooth', .28, 40); noise(t, 1.3, 200, .8, .6); },
    ouch: t => tone(620, t, .13, 'square', .12, 1150),
    giggle: t => { for (let i = 0; i < 4; i++) tone(600 + i * 45, t + i * .08, .06, 'square', .09, 480); },
    hm: t => tone(150, t, .3, 'sawtooth', .14, 118),
    alert: t => { tone(880, t, .1, 'square', .15); tone(1175, t + .1, .18, 'square', .15); },
    whoosh: t => noise(t, .3, 900, .35, .7),
    coo: t => { tone(420, t, .14, 'sine', .22, 330); tone(440, t + .17, .2, 'sine', .22, 300); },
    hair: t => [72, 76, 79, 84].forEach((n, i) => tone(hz(n), t + i * .07, .22, 'triangle', .22)),
    win: t => [60, 64, 67, 72, 0, 67, 72].forEach((n, i) => n && tone(hz(n), t + i * .1, .24, 'square', .16)),
    lose: t => [[58, .3], [57, .3], [56, .3], [55, .9]].forEach(([n, l], i) => tone(hz(n), t + i * .32, l, 'sawtooth', .17, hz(n - (i === 3 ? 2 : .4)))),
    star: t => tone(1050, t, .22, 'triangle', .3, 1580),
    type: t => tone(rand(330, 420), t, .025, 'square', .035),
  };
  return {
    init, play(n) { if (ac && !muted && ac.state === 'running') F[n](ac.currentTime + .005); },
    bgm(v, tp = .19) { on = v; tempo = tp; },
    mute(v) { muted = v; if (out) out.gain.value = v ? 0 : .8; },
    pause(v) { if (ac) (v ? ac.suspend() : ac.resume()).catch(() => {}); },
  };
})();
