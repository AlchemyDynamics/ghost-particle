/* ============================================================
   GHOST PARTICLE — Sound Engine (pure WebAudio synthesis)
   Collider sounds inherited from COLLIDOSCOPE, plus the
   spectral layer: dive whoosh, ghost drone, commune chimes.
   ============================================================ */

const SFX = (() => {
  let ctx = null;
  let muted = false;
  let unlocked = false;

  function ac() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    // iOS reports 'interrupted' (non-standard) after backgrounding/calls,
    // so resume on anything that isn't 'running', not just 'suspended'
    if (ctx.state !== 'running') ctx.resume();
    return ctx;
  }

  /* iOS unlock — must run inside the first user gesture.
     Playing a (silent) <audio> element flips the audio session to the
     "playback" category, so the ringer/silent switch no longer mutes
     WebAudio. Without this, iPhones with the side switch on hear nothing. */
  const SILENT_WAV = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YRAAAAAAAAAAAAAAAAAAAAAAAAAA';
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      const a = ac();
      const src = a.createBufferSource();
      src.buffer = a.createBuffer(1, 1, 22050);
      src.connect(a.destination);
      src.start(0);
      const el = document.createElement('audio');
      el.src = SILENT_WAV;
      el.loop = true;
      el.setAttribute('playsinline', '');
      el.play().catch(() => {});
    } catch (e) { /* sound is garnish */ }
  }
  ['touchend', 'click'].forEach(ev =>
    document.addEventListener(ev, unlock, { once: true, capture: true }));

  function env(gain, t0, attack, peak, decay) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  function tone(freq, type, attack, peak, decay, detune = 0, when = 0) {
    if (muted) return;
    const a = ac(), t0 = a.currentTime + when;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    env(g, t0, attack, peak, decay);
    o.connect(g).connect(a.destination);
    o.start(t0); o.stop(t0 + attack + decay + 0.1);
  }

  /* Rising power-up sweep during beam charge */
  function charge(duration = 2.2) {
    if (muted) return;
    const a = ac(), t0 = a.currentTime;
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(55, t0);
    o.frequency.exponentialRampToValueAtTime(880, t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.3);
    g.gain.setValueAtTime(0.12, t0 + duration - 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    const f = a.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(400, t0);
    f.frequency.exponentialRampToValueAtTime(4000, t0 + duration);
    o.connect(f).connect(g).connect(a.destination);
    o.start(t0); o.stop(t0 + duration + 0.1);
    // rising ticks like the RF cavities
    for (let i = 0; i < 14; i++) {
      tone(220 + i * 90, 'square', 0.005, 0.045, 0.06, 0, (duration / 14) * i);
    }
  }

  /* The collision boom — filtered noise burst + sub thump */
  function boom() {
    if (muted) return;
    const a = ac(), t0 = a.currentTime;
    const len = a.sampleRate * 0.8;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(5500, t0);
    f.frequency.exponentialRampToValueAtTime(120, t0 + 0.7);
    const g = a.createGain();
    g.gain.setValueAtTime(0.5, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.8);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t0);
    tone(60, 'sine', 0.005, 0.55, 0.5);   // sub thump
    tone(90, 'sine', 0.005, 0.3, 0.35);
  }

  /* The dive — a long falling shimmer, like slipping under the surface of time */
  function dive(duration = 3) {
    if (muted) return;
    const a = ac(), t0 = a.currentTime;
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1200, t0);
    o.frequency.exponentialRampToValueAtTime(70, t0 + duration);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    o.connect(g).connect(a.destination);
    o.start(t0); o.stop(t0 + duration + 0.1);
    // descending glass ticks
    for (let i = 0; i < 9; i++) {
      tone(1800 - i * 170, 'triangle', 0.005, 0.05, 0.3, 0, i * (duration / 11));
    }
    tone(50, 'sine', duration * 0.7, 0.2, 1.2); // arrival sub swell
  }

  /* Ghost drone — endless ethereal pad while inside the collision */
  let droneNodes = null;
  function droneStart() {
    if (muted || droneNodes) return;
    const a = ac(), t0 = a.currentTime;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 2.5);
    const oscs = [55, 82.5, 110.2].map((f, i) => {
      const o = a.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sine';
      o.frequency.value = f;
      o.detune.value = (i - 1) * 4;
      o.connect(g);
      o.start(t0);
      return o;
    });
    // slow breathing LFO on the pad
    const lfo = a.createOscillator(), lg = a.createGain();
    lfo.frequency.value = 0.13;
    lg.gain.value = 0.02;
    lfo.connect(lg).connect(g.gain);
    lfo.start(t0);
    g.connect(a.destination);
    droneNodes = { oscs, lfo, g };
  }
  function droneStop() {
    if (!droneNodes) return;
    try {
      const a = ac(), t0 = a.currentTime;
      droneNodes.g.gain.cancelScheduledValues(t0);
      droneNodes.g.gain.setValueAtTime(Math.max(0.0001, droneNodes.g.gain.value), t0);
      droneNodes.g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
      const nodes = droneNodes;
      setTimeout(() => { try { nodes.oscs.forEach(o => o.stop()); nodes.lfo.stop(); } catch (e) {} }, 1400);
    } catch (e) { /* garnish */ }
    droneNodes = null;
  }

  function click() { tone(880, 'sine', 0.002, 0.08, 0.07); }

  /* Communing with a particle — two soft bell partials */
  function commune() {
    tone(659.25, 'sine', 0.01, 0.1, 0.5);
    tone(987.77, 'sine', 0.01, 0.07, 0.7, 0, 0.07);
    tone(1318.5, 'triangle', 0.01, 0.04, 0.9, 0, 0.14);
  }

  /* Discovery fanfare — little arpeggio, bigger for rarer finds */
  function discover(tier = 0) {
    const base = [523.25, 659.25, 783.99, 1046.5]; // C E G C
    base.forEach((f, i) => tone(f, 'triangle', 0.01, 0.16, 0.5, 0, i * 0.09));
    if (tier >= 2) [1318.5, 1568].forEach((f, i) => tone(f, 'triangle', 0.01, 0.14, 0.6, 0, 0.4 + i * 0.1));
  }

  /* Assuming Higgs Form — a low golden bloom */
  function higgsOn() {
    [130.8, 196, 261.6, 329.6].forEach((f, i) => tone(f, 'triangle', 0.04, 0.16, 1.6, 0, i * 0.12));
    tone(65.4, 'sine', 0.1, 0.25, 2);
  }

  /* H → γγ — the golden channel decay: bright twin flashes */
  function goldenDecay() {
    tone(1567.98, 'sine', 0.005, 0.18, 1.1);
    tone(1975.5, 'sine', 0.005, 0.18, 1.1, 0, 0.05);
    tone(98, 'sine', 0.01, 0.3, 1.4);
    const a = muted ? null : ac();
    if (!a) return;
    const t0 = a.currentTime;
    const len = a.sampleRate * 0.5;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const g = a.createGain();
    g.gain.setValueAtTime(0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t0);
  }

  /* The full legendary fanfare */
  function legendary() {
    const notes = [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      tone(f, 'triangle', 0.02, 0.18, 1.4, 0, i * 0.13);
      tone(f * 2, 'sine', 0.02, 0.07, 1.2, 5, i * 0.13);
    });
    tone(65.4, 'sine', 0.05, 0.3, 2.2, 0, 0.4); // deep C pedal
  }

  function achievement() {
    [659.25, 880, 1108.7].forEach((f, i) => tone(f, 'square', 0.005, 0.06, 0.25, 0, i * 0.08));
  }

  function setMuted(v) { muted = v; if (v) droneStop(); }
  function isMuted() { return muted; }

  // sound is garnish, never load-bearing: a WebAudio failure (old Safari,
  // blocked autoplay, no audio device) must never interrupt gameplay
  const safe = fn => (...a) => { try { return fn(...a); } catch (e) { muted = true; } };

  return {
    charge: safe(charge), boom: safe(boom), dive: safe(dive), click: safe(click),
    commune: safe(commune), discover: safe(discover), legendary: safe(legendary),
    higgsOn: safe(higgsOn), goldenDecay: safe(goldenDecay), achievement: safe(achievement),
    droneStart: safe(droneStart), droneStop: safe(droneStop),
    setMuted, isMuted, unlock: safe(unlock),
  };
})();
