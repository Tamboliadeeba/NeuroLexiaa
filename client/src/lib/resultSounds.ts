/**
 * resultSounds.ts — Phase 12 Amendment
 *
 * Web Audio API result sounds for Astrotales.
 * All sounds are generated with oscillators — no audio files.
 * Low volume (~0.12). Muted when the global sound toggle is off.
 * Never overlaps guide speech (call speechSynthesis.cancel() before playing).
 *
 * Exports:
 *   playWinJingle()       — rising arpeggio ~1s, all-correct first read
 *   playSadSound()        — slow descending two-note wah-wah ~1s, all-wrong
 *   playNeutralChime()    — brief single chime ~0.4s, mixed results
 *   isSoundEnabled()      — reads localStorage 'sounds_enabled' (default true)
 *   setSoundEnabled(bool) — persists to localStorage
 */

// ─── Persistent toggle ────────────────────────────────────────────────────────

const SOUND_KEY = 'neurolexia_sounds_enabled';

export function isSoundEnabled(): boolean {
  try {
    const v = localStorage.getItem(SOUND_KEY);
    return v === null ? true : v === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean): void {
  try { localStorage.setItem(SOUND_KEY, String(on)); } catch { /* */ }
}

// ─── AudioContext singleton ───────────────────────────────────────────────────

let _ac: AudioContext | null = null;
function getAC(): AudioContext | null {
  try {
    if (!_ac || _ac.state === 'closed') {
      _ac = new AudioContext();
    }
    // Resume if suspended (autoplay policy)
    if (_ac.state === 'suspended') {
      _ac.resume().catch(() => {});
    }
    return _ac;
  } catch {
    return null;
  }
}

/** Ensure the audio context is alive after a user gesture. Call once on mic tap. */
export function primeAudioContext(): void {
  getAC();
}

// ─── Primitive: schedule a single oscillator note ─────────────────────────────

function scheduleNote(
  ac: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine',
): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.05);
}

// ─── Win jingle — rising arpeggio ────────────────────────────────────────────

/**
 * A bright rising arpeggio: C5 → E5 → G5 → C6, ~1 second total.
 * Played with a triangle oscillator for a gentle, sparkly quality.
 */
export function playWinJingle(): void {
  if (!isSoundEnabled()) return;
  const ac = getAC();
  if (!ac) return;

  const masterGain = ac.createGain();
  masterGain.gain.value = 0.12;
  masterGain.connect(ac.destination);

  const notes = [
    { freq: 523.25, t: 0.00 },  // C5
    { freq: 659.25, t: 0.18 },  // E5
    { freq: 783.99, t: 0.36 },  // G5
    { freq: 1046.5, t: 0.54 },  // C6
    { freq: 1318.5, t: 0.70 },  // E6 (final sparkle)
  ];

  const now = ac.currentTime + 0.02; // small scheduling offset
  for (const { freq, t } of notes) {
    scheduleNote(ac, masterGain, freq, now + t, 0.35, 1.0, 'triangle');
  }
}

// ─── Sad sound — descending wah-wah ──────────────────────────────────────────

/**
 * A soft, gentle two-note descending "wah-wah": G4 → E4.
 * Sine wave, slow fade, not harsh. About 1 second total.
 */
export function playSadSound(): void {
  if (!isSoundEnabled()) return;
  const ac = getAC();
  if (!ac) return;

  const masterGain = ac.createGain();
  masterGain.gain.value = 0.10;
  masterGain.connect(ac.destination);

  const now = ac.currentTime + 0.02;
  // First note: G4
  scheduleNote(ac, masterGain, 392.0, now + 0.0, 0.55, 1.0, 'sine');
  // Second note: E4 (descending)
  scheduleNote(ac, masterGain, 329.63, now + 0.5, 0.55, 1.0, 'sine');
}

// ─── Neutral chime — short single bell-like tone ──────────────────────────────

/**
 * A brief, neutral single chime (A4, ~0.4s).
 * Triangle wave for a gentle bell-like quality.
 */
export function playNeutralChime(): void {
  if (!isSoundEnabled()) return;
  const ac = getAC();
  if (!ac) return;

  const masterGain = ac.createGain();
  masterGain.gain.value = 0.10;
  masterGain.connect(ac.destination);

  const now = ac.currentTime + 0.02;
  scheduleNote(ac, masterGain, 440.0, now, 0.40, 1.0, 'triangle');
}

/**
 * Determine which result sound to play based on word states.
 * Returns 'win' | 'sad' | 'neutral'.
 * Self-reported attempts always return 'neutral'.
 */
export type ResultSoundType = 'win' | 'sad' | 'neutral';

export function classifyResult(
  correctCount: number,
  totalCount: number,
  isSelfReported: boolean,
): ResultSoundType {
  if (isSelfReported || totalCount === 0) return 'neutral';
  if (correctCount === totalCount) return 'win';
  if (correctCount === 0) return 'sad';
  return 'neutral';
}

/**
 * Play the appropriate sound after cancelling any ongoing speech synthesis.
 * Safe to call with soundType = 'neutral' to play nothing significant.
 */
export function playResultSound(type: ResultSoundType): void {
  if (!isSoundEnabled()) return;
  // Cancel speech so the mic cannot pick up the sound
  try { window.speechSynthesis?.cancel(); } catch { /* */ }
  switch (type) {
    case 'win':    return playWinJingle();
    case 'sad':    return playSadSound();
    case 'neutral': return playNeutralChime();
  }
}
