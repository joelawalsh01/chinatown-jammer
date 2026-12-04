// Procedural audio: a looping funk-pentatonic beat, rolling/grinding noise, and sound effects.
(function (CS) {
  'use strict';
  let ctx, master, music, sfx, noise, grindG, rollG, timer, step = 0, nextT = 0, muted = false;
  const A = CS.audio = {};
  const BPM = 100, S16 = 60 / BPM / 4;
  // A minor pentatonic
  const PENTA = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 784];
  const ROOTS = [55, 43.65, 49, 41.2]; // A, F, G, E
  const KICK = [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0];
  const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0];
  let melody = [];

  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function osc(type, f, t, dur, peak, dest, f2) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, 0.005, peak, dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(t, dur, peak, type, freq, dest) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    env(g, t, 0.002, peak, dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  function loop(type, freq, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = 0; s.connect(f); f.connect(g); g.connect(sfx); s.start();
    return g;
  }
  function newMelody() {
    melody = [];
    for (let i = 0; i < 16; i++) melody.push(Math.random() < (i % 4 === 2 ? 0.55 : 0.22) ? PENTA[Math.floor(Math.random() * PENTA.length)] : 0);
  }
  function sched() {
    while (nextT < ctx.currentTime + 0.12) {
      const s = step % 16, bar = Math.floor(step / 16), t = nextT;
      if (s === 0 && bar % 2 === 0) newMelody();
      if (KICK[s]) osc('sine', 150, t, 0.22, 0.9, music, 42);
      if (s === 4 || s === 12) { burst(t, 0.16, 0.45, 'highpass', 1400, music); osc('triangle', 200, t, 0.08, 0.2, music); }
      if (s % 2 === 0) burst(t, s === 14 ? 0.18 : 0.035, 0.12, 'highpass', 7500, music);
      if (BASS[s]) {
        const f = ROOTS[bar % 4] * (s === 10 || s === 14 ? 2 : 1);
        osc('sawtooth', f, t, 0.18, 0.22, bassF);
      }
      if (melody[s] && bar % 8 > 1) { osc('triangle', melody[s], t, 0.28, 0.12, music); osc('square', melody[s] * 2, t, 0.08, 0.025, music); }
      nextT += S16 * (s % 2 ? 0.88 : 1.12); // swing
      step++;
    }
  }
  let bassF;
  A.init = () => {
    try {
      if (ctx) { ctx.resume(); return; }
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
      music = ctx.createGain(); music.gain.value = 0.32; music.connect(master);
      sfx = ctx.createGain(); sfx.gain.value = 0.7; sfx.connect(master);
      bassF = ctx.createBiquadFilter(); bassF.type = 'lowpass'; bassF.frequency.value = 420; bassF.connect(music);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      grindG = loop('bandpass', 2600, 3);
      rollG = loop('lowpass', 500, 0.7);
      newMelody();
      nextT = ctx.currentTime + 0.1;
      timer = setInterval(sched, 25);
    } catch (e) { ctx = null; }
  };
  A.loops = (grind, roll) => {
    if (!ctx) return;
    grindG.gain.setTargetAtTime(grind ? 0.35 : 0, ctx.currentTime, 0.03);
    rollG.gain.setTargetAtTime(roll * 0.25, ctx.currentTime, 0.08);
  };
  A.toggleMute = () => {
    if (!ctx) return muted;
    muted = !muted; master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05);
    return muted;
  };
  A.pause = p => { if (ctx) p ? ctx.suspend() : ctx.resume(); };
  A.sfx = name => {
    if (!ctx) return;
    const t = ctx.currentTime;
    switch (name) {
      case 'jump': osc('sine', 300, t, 0.15, 0.3, sfx, 650); break;
      case 'land': osc('sine', 120, t, 0.12, 0.5, sfx, 60); burst(t, 0.06, 0.2, 'lowpass', 900, sfx); break;
      case 'coin': osc('square', 988, t, 0.06, 0.12, sfx); osc('square', 1319, t + 0.06, 0.12, 0.12, sfx); break;
      case 'tool': [523, 659, 784, 1047].forEach((f, i) => osc('triangle', f, t + i * 0.07, 0.2, 0.25, sfx)); break;
      case 'food': [392, 523, 440, 659].forEach((f, i) => osc('sine', f, t + i * 0.05, 0.12, 0.25, sfx)); break;
      case 'grind': burst(t, 0.12, 0.4, 'bandpass', 3200, sfx); osc('square', 1800, t, 0.05, 0.06, sfx); break;
      case 'bail': burst(t, 0.5, 0.6, 'lowpass', 1200, sfx); osc('sawtooth', 220, t, 0.4, 0.2, sfx, 60); break;
      case 'bank': [659, 784, 988].forEach(f => osc('triangle', f, t, 0.35, 0.18, sfx)); break;
      case 'horn': osc('sawtooth', 311, t, 0.7, 0.12, sfx); osc('sawtooth', 370, t, 0.7, 0.1, sfx); break;
      case 'done': [523, 659, 784, 1047, 1319].forEach((f, i) => osc('triangle', f, t + i * 0.1, 0.4, 0.25, sfx)); break;
    }
  };
})(window.CS);
