/**
 * childPortalLaunchAudio.ts
 *
 * All synthesised sound effects for the child-portal rocket launch.
 * Uses only the Web Audio API — no audio files.
 * One AudioContext is created on demand and reused.
 *
 * Respects the global Sounds toggle (neurolexia_sounds_enabled in localStorage).
 * Silent when prefers-reduced-motion is set (spec §SOUND).
 *
 * Exported API:
 *   buildLaunchAudio(ac)   → LaunchAudio
 *   LaunchAudio.playLaunch()   — rocket rumble + slide-whistle
 *   LaunchAudio.playPortal()   — bloop + 4 sparkle chimes
 *   LaunchAudio.playWarp()     — zooom sweep
 *   LaunchAudio.playReveal()   — springy boing + pop
 *   LaunchAudio.dispose()      — stop all nodes, close context
 */

const SOUND_KEY = 'neurolexia_sounds_enabled';

function isMuted(): boolean {
  try { return localStorage.getItem(SOUND_KEY) === 'false'; } catch { return false; }
}

function prefersReduced(): boolean {
  return typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// ─── AudioContext accessor ────────────────────────────────────────────────────

function getAC(): AudioContext | null {
  if (isMuted() || prefersReduced()) return null;
  try {
    const AC = window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    return new AC();
  } catch { return null; }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function ramp(param: AudioParam, from: number, to: number, startT: number, endT: number) {
  param.setValueAtTime(from, startT);
  param.linearRampToValueAtTime(to, endT);
}

function expRamp(param: AudioParam, from: number, to: number, startT: number, endT: number) {
  param.setValueAtTime(from, startT);
  param.exponentialRampToValueAtTime(Math.max(0.0001, to), endT);
}

// ─── Sound builders ───────────────────────────────────────────────────────────

/**
 * Launch sound: low rocket rumble (filtered noise) + rising slide-whistle.
 * Duration ≈ 2.4 s (scaled ×2.17 from 1.1 s).  Starts when the rocket enters.
 */
function playLaunch(ac: AudioContext): void {
  const t = ac.currentTime + 0.01;

  // Rumble: white noise → lowpass → gain envelope
  // Buffer covers the full scaled duration (3.0 s for safety margin).
  const noiseLen = Math.ceil(ac.sampleRate * 3.0);
  const noiseBuf = ac.createBuffer(1, noiseLen, ac.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) nd[i] = Math.random() * 2 - 1;
  const noiseSrc = ac.createBufferSource();
  noiseSrc.buffer = noiseBuf;

  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(60, t);
  lp.frequency.linearRampToValueAtTime(280, t + 2.39);

  const rumbleGain = ac.createGain();
  rumbleGain.gain.setValueAtTime(0, t);
  rumbleGain.gain.linearRampToValueAtTime(0.10, t + 0.39);  // 0.18 × 2.17
  rumbleGain.gain.linearRampToValueAtTime(0.14, t + 1.52);  // 0.70 × 2.17
  rumbleGain.gain.linearRampToValueAtTime(0, t + 2.82);     // 1.30 × 2.17

  noiseSrc.connect(lp);
  lp.connect(rumbleGain);
  rumbleGain.connect(ac.destination);
  noiseSrc.start(t);
  noiseSrc.stop(t + 3.0);

  // Slide-whistle: sine osc rising from 200 → 1200 Hz
  const whistle = ac.createOscillator();
  whistle.type = 'sine';
  whistle.frequency.setValueAtTime(200, t + 0.11);          // 0.05 × 2.17
  whistle.frequency.exponentialRampToValueAtTime(1200, t + 2.06); // 0.95 × 2.17

  const whistleGain = ac.createGain();
  whistleGain.gain.setValueAtTime(0, t);
  whistleGain.gain.linearRampToValueAtTime(0.08, t + 0.26); // 0.12 × 2.17
  whistleGain.gain.linearRampToValueAtTime(0.05, t + 1.74); // 0.80 × 2.17
  whistleGain.gain.linearRampToValueAtTime(0, t + 2.28);    // 1.05 × 2.17

  whistle.connect(whistleGain);
  whistleGain.connect(ac.destination);
  whistle.start(t + 0.11);
  whistle.stop(t + 2.28);
}

/**
 * Portal sound: "bloop" + 4 rising sparkle chimes.
 * Duration ≈ 1.74 s (scaled ×2.17 from 0.8 s).  Plays when the portal ring opens.
 */
function playPortal(ac: AudioContext): void {
  const t = ac.currentTime + 0.005;

  // Bloop: sine sweep down then up (classic bloop)
  const bloop = ac.createOscillator();
  bloop.type = 'sine';
  bloop.frequency.setValueAtTime(180, t);
  bloop.frequency.exponentialRampToValueAtTime(80,  t + 0.26); // 0.12 × 2.17
  bloop.frequency.exponentialRampToValueAtTime(320, t + 0.61); // 0.28 × 2.17

  const bloopGain = ac.createGain();
  bloopGain.gain.setValueAtTime(0.12, t);
  bloopGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.76); // 0.35 × 2.17

  bloop.connect(bloopGain);
  bloopGain.connect(ac.destination);
  bloop.start(t);
  bloop.stop(t + 0.83); // 0.38 × 2.17

  // 4 sparkle chimes — pentatonic rising: C5, E5, G5, B5
  // Delay and duration each scaled ×2.17.
  const chimeFreqs = [523.25, 659.25, 783.99, 987.77];
  chimeFreqs.forEach((freq, i) => {
    const delay = (0.30 + i * 0.11) * 2.17; // 0.65 s base + 0.24 s between chimes
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const g = ac.createGain();
    g.gain.setValueAtTime(0.09, t + delay);
    g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.48); // 0.22 × 2.17

    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t + delay);
    osc.stop(t + delay + 0.54); // 0.25 × 2.17
  });
}

/**
 * Warp sound: rising "zooom" — sawtooth sweep + filtered noise wobble.
 * Duration ≈ 1.95 s (scaled ×2.17 from 0.9 s).  Starts at WARP_START_MS.
 */
function playWarp(ac: AudioContext): void {
  const t = ac.currentTime + 0.005;

  // Sawtooth osc with heavy portamento up
  const saw = ac.createOscillator();
  saw.type = 'sawtooth';
  saw.frequency.setValueAtTime(55, t);
  saw.frequency.exponentialRampToValueAtTime(880, t + 1.84); // 0.85 × 2.17

  // Slight wobble via LFO
  const lfo = ac.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 8;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 28;
  lfo.connect(lfoGain);
  lfoGain.connect(saw.frequency);

  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 120;

  const sawGain = ac.createGain();
  sawGain.gain.setValueAtTime(0, t);
  sawGain.gain.linearRampToValueAtTime(0.11, t + 0.17);  // 0.08 × 2.17
  sawGain.gain.linearRampToValueAtTime(0.08, t + 1.63);  // 0.75 × 2.17
  sawGain.gain.linearRampToValueAtTime(0, t + 1.95);     // 0.90 × 2.17

  saw.connect(hp);
  hp.connect(sawGain);
  sawGain.connect(ac.destination);
  lfo.start(t);
  saw.start(t);
  lfo.stop(t + 1.95);
  saw.stop(t + 1.95);

  // Filtered noise swoosh underneath
  const nsLen = Math.ceil(ac.sampleRate * 2.06); // 0.95 × 2.17
  const nsBuf = ac.createBuffer(1, nsLen, ac.sampleRate);
  const nsd = nsBuf.getChannelData(0);
  for (let i = 0; i < nsLen; i++) nsd[i] = Math.random() * 2 - 1;
  const nsSrc = ac.createBufferSource();
  nsSrc.buffer = nsBuf;

  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(400, t);
  bp.frequency.exponentialRampToValueAtTime(3200, t + 1.84); // 0.85 × 2.17
  bp.Q.value = 1.5;

  const noiseGain = ac.createGain();
  noiseGain.gain.setValueAtTime(0, t);
  noiseGain.gain.linearRampToValueAtTime(0.06, t + 0.22); // 0.10 × 2.17
  noiseGain.gain.linearRampToValueAtTime(0, t + 1.95);    // 0.90 × 2.17

  nsSrc.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(ac.destination);
  nsSrc.start(t);
  nsSrc.stop(t + 2.06);
}

/**
 * Reveal sound: springy "boing" + small pop.
 * Duration ≈ 1.09 s (scaled ×2.17 from 0.5 s).  Plays when the child portal is revealed.
 */
function playReveal(ac: AudioContext): void {
  const t = ac.currentTime + 0.005;

  // Boing: sine bounce (exponential freq sweep up + back)
  const boing = ac.createOscillator();
  boing.type = 'sine';
  boing.frequency.setValueAtTime(220, t);
  boing.frequency.exponentialRampToValueAtTime(880, t + 0.30); // 0.14 × 2.17
  boing.frequency.exponentialRampToValueAtTime(440, t + 0.65); // 0.30 × 2.17
  boing.frequency.exponentialRampToValueAtTime(660, t + 0.91); // 0.42 × 2.17

  const boingGain = ac.createGain();
  boingGain.gain.setValueAtTime(0.10, t);
  boingGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.04); // 0.48 × 2.17

  boing.connect(boingGain);
  boingGain.connect(ac.destination);
  boing.start(t);
  boing.stop(t + 1.09); // 0.50 × 2.17

  // Pop: very short sine burst at ~600 Hz (kept short — it's a punctuation sound)
  const pop = ac.createOscillator();
  pop.type = 'sine';
  pop.frequency.value = 620;
  const popGain = ac.createGain();
  popGain.gain.setValueAtTime(0.08, t + 0.11);  // 0.05 × 2.17
  popGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); // 0.12 × 2.17
  pop.connect(popGain);
  popGain.connect(ac.destination);
  pop.start(t + 0.11);
  pop.stop(t + 0.30); // 0.14 × 2.17
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface LaunchAudio {
  playLaunch(): void;
  playPortal(): void;
  playWarp(): void;
  playReveal(): void;
  dispose(): void;
}

/**
 * Create a LaunchAudio handle bound to a fresh AudioContext.
 * Call dispose() when the transition finishes to close the AC.
 * Returns null if audio is muted, unavailable, or prefers-reduced-motion is set.
 */
export function buildLaunchAudio(): LaunchAudio | null {
  const context = getAC();
  if (!context) return null;
  const ac: AudioContext = context;

  // Resume on first call (browsers may start suspended)
  void ac.resume().catch(() => {});

  let disposed = false;

  function guard(fn: (ac: AudioContext) => void) {
    return () => {
      if (disposed || isMuted() || prefersReduced()) return;
      if (ac.state === 'closed') return;
      if (ac.state === 'suspended') { void ac.resume(); }
      try { fn(ac); } catch { /* audio unavailable */ }
    };
  }

  return {
    playLaunch:  guard(playLaunch),
    playPortal:  guard(playPortal),
    playWarp:    guard(playWarp),
    playReveal:  guard(playReveal),
    dispose() {
      disposed = true;
      try { ac.close(); } catch { /* already closed */ }
    },
  };
}
