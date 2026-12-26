/**
 * orbitSounds.ts — Phase 10 Amendment: Word Orbit game sounds.
 *
 * All sounds are generated via the Web Audio API — no audio files.
 * Low volume (~0.13). Mutable via localStorage 'neurolexia_sounds_enabled'.
 * AudioContext is resumed on first user gesture (call primeOrbitAudio() on tap).
 * speechSynthesis.cancel() is called before each sound to prevent overlap.
 *
 * Exports:
 *   primeOrbitAudio()        — resume AudioContext after user gesture
 *   playTileWin()            — short bright two-note rising chime (~0.4s), tile placed correctly
 *   playTileWrong()          — soft two-note descending bonk (~0.4s), tile placed wrongly
 *   playWordComplete()       — rising arpeggio four notes (~1s), word solved
 *   isOrbitSoundEnabled()    — reads localStorage (default true)
 *   setOrbitSoundEnabled(b)  — persists to localStorage
 */

const SOUND_KEY = 'neurolexia_sounds_enabled';

export function isOrbitSoundEnabled(): boolean {
  try {
    const v = localStorage.getItem(SOUND_KEY);
    return v === null ? true : v === 'true';
  } catch {
    return true;
  }
}

export function setOrbitSoundEnabled(on: boolean): void {
  try { localStorage.setItem(SOUND_KEY, String(on)); } catch { /* */ }
}

// ─── AudioContext singleton ────────────────────────────────────────────────

let _ac: AudioContext | null = null;

function getAC(): AudioContext | null {
  if (!isOrbitSoundEnabled()) return null;
  try {
    if (!_ac || _ac.state === 'closed') {
      _ac = new AudioContext();
    }
    if (_ac.state === 'suspended') {
      _ac.resume().catch(() => {});
    }
    return _ac;
  } catch {
    return null;
  }
}

export function primeOrbitAudio(): void {
  getAC();
}

// ─── Note scheduler ────────────────────────────────────────────────────────

function scheduleNote(
  ac: AudioContext,
  dest: AudioNode,
  freq: number,
  start: number,
  dur: number,
  peak: number,
  type: OscillatorType = 'triangle',
): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(start);
  osc.stop(start + dur + 0.04);
}

function cancelSpeech(): void {
  try { window.speechSynthesis?.cancel(); } catch { /* */ }
}

// ─── Tile placed CORRECTLY — bright two-note rising chime (~0.4s) ──────────

/**
 * Two-note rising chime: E5 → A5.
 * Triangle wave for a gentle bell-like quality.
 */
export function playTileWin(): void {
  const ac = getAC();
  if (!ac) return;
  cancelSpeech();

  const master = ac.createGain();
  master.gain.value = 0.13;
  master.connect(ac.destination);

  const now = ac.currentTime + 0.015;
  scheduleNote(ac, master, 659.25, now + 0.00, 0.22, 1.0, 'triangle'); // E5
  scheduleNote(ac, master, 880.00, now + 0.18, 0.28, 1.0, 'triangle'); // A5
}

// ─── Tile placed WRONGLY — soft descending bonk (~0.4s) ──────────────────

/**
 * Two-note descending sine: G4 → D4.
 * Sine for a soft, rounded "bonk" — not harsh.
 */
export function playTileWrong(): void {
  const ac = getAC();
  if (!ac) return;
  cancelSpeech();

  const master = ac.createGain();
  master.gain.value = 0.11;
  master.connect(ac.destination);

  const now = ac.currentTime + 0.015;
  scheduleNote(ac, master, 392.00, now + 0.00, 0.24, 1.0, 'sine'); // G4
  scheduleNote(ac, master, 293.66, now + 0.20, 0.26, 1.0, 'sine'); // D4
}

// ─── Word COMPLETE — rising arpeggio four notes (~1s) ─────────────────────

/**
 * Rising arpeggio: C5 → E5 → G5 → C6.
 * Triangle wave. Slightly longer than tile win so it feels like a reward.
 */
export function playWordComplete(): void {
  const ac = getAC();
  if (!ac) return;
  cancelSpeech();

  const master = ac.createGain();
  master.gain.value = 0.13;
  master.connect(ac.destination);

  const notes = [
    { freq: 523.25, t: 0.00 },  // C5
    { freq: 659.25, t: 0.20 },  // E5
    { freq: 783.99, t: 0.40 },  // G5
    { freq: 1046.5, t: 0.60 },  // C6
  ];

  const now = ac.currentTime + 0.015;
  for (const { freq, t } of notes) {
    scheduleNote(ac, master, freq, now + t, 0.35, 1.0, 'triangle');
  }
}
