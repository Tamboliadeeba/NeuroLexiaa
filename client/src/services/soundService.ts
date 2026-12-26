/**
 * soundService.ts — Central sound manager for the NeuroLexia child portal.
 *
 * Owns a single shared AudioContext.  Exposes:
 *   playClick()             — very short (~55 ms) soft tick/pop, 600–900 Hz.
 *   playWinSong()           — plays /sounds/win-song.mpeg loaded via fetch +
 *                             decodeAudioData, cached after first load.
 *                             Falls back to playWinJingle() if the file fails.
 *                             Only one instance plays at a time.
 *                             Calls speechSynthesis.cancel() before starting.
 *   stopWinSong()           — stop any currently playing win song (call on
 *                             route change / unmount).
 *   primeAudio()            — resume the AudioContext on first user gesture
 *                             (satisfies browser autoplay policy) AND starts
 *                             pre-loading the win song buffer AND the tick buffer.
 *   playCountdownTick()     — play tick.mpeg for ~0.5 s then stop (perSecond mode).
 *                             Falls back to a generated beep if the file fails.
 *   playCountdownClip()     — start tick.mpeg from the beginning (clip mode).
 *   stopCountdownClip()     — stop any in-progress clip immediately.
 *   COUNTDOWN_SOUND_MODE    — "perSecond" | "clip" (config constant).
 *   playWrongLetter()       — plays wrong-answer.mpeg for Word Orbit wrong placements.
 *                             Restart semantics (stop + replay). Falls back to
 *                             generated two-note descending cue.
 *   stopWrongLetter()       — stop any in-progress wrong-letter sound.
 *   playWrongAnswer()       — plays /sounds/wrong-answer.mpeg for up to
 *                             WRONG_SOUND_MAX_SECONDS, with a 0.3-s gain fade-out.
 *                             Only one copy at a time; a new call restarts it.
 *                             Falls back to a generated incorrect cue if the file
 *                             fails to load.
 *   stopWrongAnswer()       — stop the wrong-answer sound immediately.
 *
 * Re-exports from the existing game-sound modules so callers only need
 * this one import:
 *   playResultSound / classifyResult / isSoundEnabled / setSoundEnabled
 *     (from resultSounds — Astrotales win / sad / neutral)
 *   primeOrbitAudio / playTileWin / playTileWrong / playWordComplete
 *   isOrbitSoundEnabled / setOrbitSoundEnabled
 *     (from orbitSounds — Word Orbit tile sounds)
 *
 * NOTE: We deliberately do NOT call speechSynthesis.cancel() in playClick().
 * The click is inaudible alongside TTS and cancelling speech mid-sentence
 * would break the guide's narration.
 */

// ─── Shared mute flag (same key as game sounds) ───────────────────────────────

const SOUND_KEY = 'neurolexia_sounds_enabled';

function isMuted(): boolean {
  try {
    const v = localStorage.getItem(SOUND_KEY);
    return v === 'false'; // default = enabled
  } catch {
    return false;
  }
}

// ─── Single shared AudioContext ───────────────────────────────────────────────

let _ac: AudioContext | null = null;

function getAC(): AudioContext | null {
  if (isMuted()) return null;
  try {
    if (!_ac || _ac.state === 'closed') {
      _ac = new AudioContext();
    }
    if (_ac.state === 'suspended') {
      void _ac.resume();
    }
    return _ac;
  } catch {
    return null;
  }
}

/**
 * Call once on any user gesture to satisfy autoplay policy.
 * Safe to call many times.  Also kicks off win-song pre-load.
 */
export function primeAudio(): void {
  const ac = getAC();
  if (ac) {
    // Kick off background pre-loads so sounds are ready before first use
    void _loadWinSongBuffer(ac);
    void _loadCorrectLetterBuffer(ac);
    void _loadBubblePopBuffer(ac);
    void _loadTickBuffer(ac);
    void _loadTimesUpBuffer(ac);
    void _loadWrongAnswerBuffer(ac);
    void _loadWrongLetterBuffer(ac);
  }
}

// ─── Click sound ─────────────────────────────────────────────────────────────

// Track last-click time so we never stack more than one click per 30 ms
// (prevents audio spam if a focus/pointer event pair both fire).
let _lastClickAt = 0;

/**
 * Play a very short, soft "tick" UI click sound.
 * Triangle oscillator, 600–900 Hz range, 55 ms total, quick attack/decay.
 * ±5 % random pitch variation on each call for a natural feel.
 * Skipped silently when muted or when called within 30 ms of the last call.
 */
export function playClick(): void {
  const now = Date.now();
  if (now - _lastClickAt < 30) return;
  _lastClickAt = now;

  const ac = getAC();
  if (!ac) return;

  // Base frequency in 600–900 Hz range, with ±5% random variation
  const baseHz = 700;
  const variation = 1 + (Math.random() * 0.10 - 0.05); // 0.95 – 1.05
  const freq = baseHz * variation;

  const osc = ac.createOscillator();
  const gain = ac.createGain();

  osc.type = 'triangle';
  osc.frequency.value = freq;

  const t = ac.currentTime + 0.005; // tiny scheduling offset
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.07, t + 0.008);   // fast attack
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055); // decay to silence

  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.065);
}

// ─── Star fill sounds ─────────────────────────────────────────────────────────

/**
 * playStarFill(index)
 *
 * A rising "ting" for each star that fills.  index 0 = first star (lowest note),
 * index 2 = third star (highest note).  Three distinct pitches so the sequence
 * sounds like a short melody: E5 → G5 → B5.
 *
 * Duration ~240 ms each.  Very soft (gain 0.10).
 * Skipped silently when muted.
 */
const STAR_NOTES_HZ = [659.25, 783.99, 987.77] as const; // E5 / G5 / B5

export function playStarFill(index: 0 | 1 | 2): void {
  const ac = getAC();
  if (!ac) return;

  const freq = STAR_NOTES_HZ[index] ?? STAR_NOTES_HZ[0];
  const now = ac.currentTime + 0.005;

  // Primary oscillator — bright triangle
  const osc1 = ac.createOscillator();
  const gain1 = ac.createGain();
  osc1.type = 'triangle';
  osc1.frequency.value = freq;
  gain1.gain.setValueAtTime(0, now);
  gain1.gain.linearRampToValueAtTime(0.10, now + 0.015);
  gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  osc1.connect(gain1);
  gain1.connect(ac.destination);
  osc1.start(now);
  osc1.stop(now + 0.25);

  // Octave shimmer — quiet sine one octave up
  const osc2 = ac.createOscillator();
  const gain2 = ac.createGain();
  osc2.type = 'sine';
  osc2.frequency.value = freq * 2;
  gain2.gain.setValueAtTime(0, now);
  gain2.gain.linearRampToValueAtTime(0.04, now + 0.015);
  gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  osc2.connect(gain2);
  gain2.connect(ac.destination);
  osc2.start(now);
  osc2.stop(now + 0.20);
}

/**
 * playEncouragingChime()
 * Gentle two-note descending chime for 0-star outcome.
 * Soft, warm, not sad — just a gentle nudge to try again.
 */
export function playEncouragingChime(): void {
  const ac = getAC();
  if (!ac) return;
  const now = ac.currentTime + 0.005;

  const scheduleNote = (freq: number, t: number) => {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, now + t);
    gain.gain.linearRampToValueAtTime(0.07, now + t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.35);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now + t);
    osc.stop(now + t + 0.40);
  };

  scheduleNote(523.25, 0.00);  // C5
  scheduleNote(392.00, 0.30);  // G4
}

/**
 * playCounterTick()
 * Ultra-short quiet tick played once per star as the counter counts up.
 */
export function playCounterTick(): void {
  const ac = getAC();
  if (!ac) return;
  const now = ac.currentTime + 0.005;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.value = 880;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.05, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

// ─── Correct-letter sound ──────────────────────────────────────────────────────

const CORRECT_LETTER_URL = '/sounds/correct-letter.mpeg';

// Cached decoded buffer — null = not loaded yet, false = load failed
let _correctLetterBuffer: AudioBuffer | null | false = null;
// In-flight load promise (prevents duplicate fetches)
let _correctLetterLoading: Promise<AudioBuffer | false> | null = null;
// Currently playing source (for one-at-a-time guard)
let _correctLetterSource: AudioBufferSourceNode | null = null;

/** Internal: fetch + decode the correct-letter sound once. */
async function _loadCorrectLetterBuffer(ac: AudioContext): Promise<AudioBuffer | false> {
  if (_correctLetterBuffer !== null) return _correctLetterBuffer;
  if (_correctLetterLoading) return _correctLetterLoading;

  _correctLetterLoading = (async () => {
    try {
      const resp = await fetch(CORRECT_LETTER_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrayBuf = await resp.arrayBuffer();
      const decoded = await ac.decodeAudioData(arrayBuf);
      _correctLetterBuffer = decoded;
      return decoded;
    } catch {
      _correctLetterBuffer = false; // failed — never retry
      return false;
    } finally {
      _correctLetterLoading = null;
    }
  })();
  return _correctLetterLoading;
}

/**
 * playCorrectLetter()
 *
 * Play /sounds/correct-letter.mpeg (≈ 1.4 s) through the shared AudioContext.
 * - Loads and caches the buffer on first call (pre-load on primeAudio()).
 * - Only one copy plays at a time; a second call while already playing RESTARTS
 *   from the beginning (so rapid correct placements don't stack voices).
 * - Falls back to playWinJingle() if the file fails to load.
 * - Respects the global sound toggle.
 * - Returns a Promise that resolves when the sound ends (or immediately on mute/error).
 */
export async function playCorrectLetter(): Promise<void> {
  const ac = getAC();
  if (!ac) return; // muted

  // Stop any currently playing instance so a new one restarts from the beginning
  if (_correctLetterSource) {
    try { _correctLetterSource.stop(); } catch { /* already ended */ }
    _correctLetterSource = null;
  }

  const buffer = await _loadCorrectLetterBuffer(ac);

  if (!buffer) {
    // File failed — fall back to generated chime
    const { playWinJingle } = await import('../lib/resultSounds');
    playWinJingle();
    return;
  }

  // Re-check mute after async gap
  if (isMuted()) return;
  if (ac.state === 'suspended') { try { await ac.resume(); } catch { /* */ } }
  if (ac.state === 'closed') return;

  return new Promise<void>((resolve) => {
    const gain = ac.createGain();
    gain.gain.value = 0.8;
    gain.connect(ac.destination);

    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);

    src.onended = () => {
      if (_correctLetterSource === src) _correctLetterSource = null;
      resolve();
    };

    _correctLetterSource = src;
    try {
      src.start(0);
    } catch {
      _correctLetterSource = null;
      resolve();
    }
  });
}

/**
 * stopCorrectLetter()
 * Stop the correct-letter sound if it is currently playing.
 * Call on unmount or route change.
 */
export function stopCorrectLetter(): void {
  if (_correctLetterSource) {
    try { _correctLetterSource.stop(); } catch { /* already stopped */ }
    _correctLetterSource = null;
  }
}

// ─── Win song ─────────────────────────────────────────────────────────────────

const WIN_SONG_URL = '/sounds/win-song.mpeg';

// Cached decoded buffer — null = not loaded yet, false = load failed
let _winSongBuffer: AudioBuffer | null | false = null;
// Currently playing source node (for stop / dedup)
let _winSongSource: AudioBufferSourceNode | null = null;
// In-flight load promise (prevents duplicate fetches)
let _winSongLoading: Promise<AudioBuffer | false> | null = null;

/** Internal: fetch + decode the win song once.  Returns buffer or false on error. */
async function _loadWinSongBuffer(ac: AudioContext): Promise<AudioBuffer | false> {
  if (_winSongBuffer !== null) return _winSongBuffer;   // already loaded (or failed)
  if (_winSongLoading) return _winSongLoading;           // in flight

  _winSongLoading = (async () => {
    try {
      const resp = await fetch(WIN_SONG_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrayBuf = await resp.arrayBuffer();
      const decoded = await ac.decodeAudioData(arrayBuf);
      _winSongBuffer = decoded;
      return decoded;
    } catch {
      _winSongBuffer = false; // mark as failed — never retry
      return false;
    } finally {
      _winSongLoading = null;
    }
  })();

  return _winSongLoading;
}

/**
 * Stop any currently playing win song immediately.
 * Safe to call even when nothing is playing.
 */
export function stopWinSong(): void {
  if (_winSongSource) {
    try { _winSongSource.stop(); } catch { /* already stopped */ }
    _winSongSource = null;
  }
}

/**
 * Play the win song (/sounds/win-song.mpeg) through the shared AudioContext.
 *
 * - Loads and caches the file on first call (pre-load happens on primeAudio()).
 * - Only one copy plays at a time; a second call while playing is a no-op.
 * - Calls speechSynthesis.cancel() before starting so TTS never overlaps.
 * - Falls back to playWinJingle() if the file cannot be loaded.
 * - Respects the global sound toggle.
 * - Returns a Promise that resolves when the song ends (or immediately on mute/error).
 *   Callers may await it to queue guide speech after the song.
 */
export async function playWinSong(): Promise<void> {
  // Respect mute toggle
  const ac = getAC();
  if (!ac) return;

  // No-op if already playing
  if (_winSongSource) return;

  // Cancel any ongoing TTS so they don't overlap
  try { window.speechSynthesis?.cancel(); } catch { /* */ }

  // Ensure buffer is loaded
  const buffer = await _loadWinSongBuffer(ac);

  if (!buffer) {
    // File failed to load — fall back to generated jingle
    const { playWinJingle } = await import('../lib/resultSounds');
    playWinJingle();
    return;
  }

  // Check mute again (may have changed while loading)
  if (isMuted()) return;
  // Re-check AC state after the async gap
  if (ac.state === 'suspended') { try { await ac.resume(); } catch { /* */ } }
  if (ac.state === 'closed') return;

  return new Promise<void>((resolve) => {
    const gain = ac.createGain();
    gain.gain.value = 0.8;
    gain.connect(ac.destination);

    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);

    src.onended = () => {
      if (_winSongSource === src) _winSongSource = null;
      resolve();
    };

    _winSongSource = src;
    try {
      src.start(0);
    } catch {
      _winSongSource = null;
      resolve();
    }
  });
}

// ─── Bubble pop sound ─────────────────────────────────────────────────────────

const BUBBLE_POP_URL = '/sounds/bubble-pop.mpeg';

// Cached decoded buffer — null = not loaded, false = load failed
let _bubblePopBuffer: AudioBuffer | null | false = null;
// In-flight load promise
let _bubblePopLoading: Promise<AudioBuffer | false> | null = null;

/** Internal: fetch + decode bubble-pop.mpeg once. */
async function _loadBubblePopBuffer(ac: AudioContext): Promise<AudioBuffer | false> {
  if (_bubblePopBuffer !== null) return _bubblePopBuffer;
  if (_bubblePopLoading) return _bubblePopLoading;

  _bubblePopLoading = (async () => {
    try {
      const resp = await fetch(BUBBLE_POP_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const arrayBuf = await resp.arrayBuffer();
      const decoded = await ac.decodeAudioData(arrayBuf);
      _bubblePopBuffer = decoded;
      return decoded;
    } catch {
      _bubblePopBuffer = false; // failed — never retry
      return false;
    } finally {
      _bubblePopLoading = null;
    }
  })();
  return _bubblePopLoading;
}

/**
 * playBubblePop()
 *
 * Plays /sounds/bubble-pop.mpeg (~1 s) through the shared AudioContext.
 * - Loads and caches the buffer on first call (pre-loaded on primeAudio()).
 * - Up to 3 overlapping voices (MAX_POP_VOICES = 3); extra calls are dropped.
 * - Tiny random pitch variation: playbackRate 0.97–1.03 so pops never sound identical.
 * - Falls back to the generated oscillator pop if the file cannot be loaded.
 * - Respects the global sound toggle and the browser audio unlock rule.
 *
 * The `soft` parameter is kept for API compatibility with existing call-sites but
 * does not change behaviour when the file is available (the file itself is the pop).
 */

const MAX_POP_VOICES = 3;
let _activePopVoices = 0;

export function playBubblePop(_soft = false): void {
  if (isMuted()) return;
  if (_activePopVoices >= MAX_POP_VOICES) return;

  const ac = getAC();
  if (!ac) return;

  // Kick off async load; play when ready (fire-and-forget)
  void _loadBubblePopBuffer(ac).then((buffer) => {
    if (!buffer) {
      // File failed — fall back to generated oscillator pop
      _playGeneratedPop(ac);
      return;
    }
    if (isMuted()) return;
    if (ac.state === 'closed') return;
    if (ac.state === 'suspended') { void ac.resume(); }

    _activePopVoices += 1;

    const gain = ac.createGain();
    gain.gain.value = 0.8;
    gain.connect(ac.destination);

    const src = ac.createBufferSource();
    src.buffer = buffer;
    // Tiny pitch variation: 0.97–1.03
    src.playbackRate.value = 0.97 + Math.random() * 0.06;
    src.connect(gain);

    src.onended = () => {
      _activePopVoices = Math.max(0, _activePopVoices - 1);
    };

    try {
      src.start(0);
    } catch {
      _activePopVoices = Math.max(0, _activePopVoices - 1);
    }
  });
}

/** Fallback generated pop used when the audio file fails to load. */
function _playGeneratedPop(ac: AudioContext): void {
  const pitchVar = 1 + (Math.random() * 0.10 - 0.05);
  const now = ac.currentTime + 0.005;

  const masterGain = ac.createGain();
  masterGain.gain.value = 0.25;
  masterGain.connect(ac.destination);

  // Noise burst
  const bufLen = Math.ceil(ac.sampleRate * 0.10);
  const buf = ac.createBuffer(1, bufLen, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
  const noiseSrc = ac.createBufferSource();
  noiseSrc.buffer = buf;
  const hpf = ac.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.frequency.value = 1200 * pitchVar;
  const noiseGain = ac.createGain();
  noiseGain.gain.setValueAtTime(0, now);
  noiseGain.gain.linearRampToValueAtTime(0.80, now + 0.004);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
  noiseSrc.connect(hpf);
  hpf.connect(noiseGain);
  noiseGain.connect(masterGain);
  noiseSrc.start(now);
  noiseSrc.stop(now + 0.11);

  // Bloop
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(860 * pitchVar, now);
  osc.frequency.exponentialRampToValueAtTime(220 * pitchVar, now + 0.16);
  const bg = ac.createGain();
  bg.gain.setValueAtTime(0, now);
  bg.gain.linearRampToValueAtTime(0.70, now + 0.006);
  bg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  osc.connect(bg);
  bg.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.17);
}

// ─── Times-up sound ───────────────────────────────────────────────────────────

const TIMES_UP_URL = '/sounds/times-up.mpeg';

let _timesUpBuffer: AudioBuffer | null | false = null;
let _timesUpLoading: Promise<AudioBuffer | false> | null = null;
let _timesUpSource: AudioBufferSourceNode | null = null;

async function _loadTimesUpBuffer(ac: AudioContext): Promise<AudioBuffer | false> {
  if (_timesUpBuffer !== null) return _timesUpBuffer;
  if (_timesUpLoading) return _timesUpLoading;
  _timesUpLoading = (async () => {
    try {
      const resp = await fetch(TIMES_UP_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      const decoded = await ac.decodeAudioData(ab);
      _timesUpBuffer = decoded;
      return decoded;
    } catch {
      _timesUpBuffer = false;
      return false;
    } finally {
      _timesUpLoading = null;
    }
  })();
  return _timesUpLoading;
}

/**
 * stopTimesUp()
 * Stop any currently playing times-up sound immediately.
 */
export function stopTimesUp(): void {
  if (_timesUpSource) {
    try { _timesUpSource.stop(); } catch { /* already ended */ }
    _timesUpSource = null;
  }
}

/**
 * playTimesUp()
 * Plays /sounds/times-up.mpeg through the shared AudioContext.
 * Only one instance at a time. Respects the Sounds toggle.
 * Falls back silently if the file fails.
 */
export function playTimesUp(): void {
  if (isMuted()) return;
  const ac = getAC();
  if (!ac) return;
  if (_timesUpSource) return; // already playing

  void _loadTimesUpBuffer(ac).then((buffer) => {
    if (!buffer || isMuted()) return;
    if (ac.state === 'closed') return;
    if (ac.state === 'suspended') { void ac.resume(); }

    const gain = ac.createGain();
    gain.gain.value = 0.85;
    gain.connect(ac.destination);

    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    _timesUpSource = src;

    src.onended = () => {
      if (_timesUpSource === src) _timesUpSource = null;
    };

    try {
      src.start(0);
    } catch {
      _timesUpSource = null;
    }
  });
}

// ─── Countdown tick sound (Sound Bubbles last-8-seconds) ─────────────────────
//
// tick.mpeg is the only tick file; it serves both roles:
//   "clip" mode  → play from start, let it run until stopCountdownClip()
//   "perSecond"  → play from start, stop after TICK_SINGLE_MS (~0.5 s)
//
// Volume is kept at 0.7 (lower than pop at 0.8, lower than times-up).
// Falls back to a generated short beep if the file cannot be loaded.

/**
 * COUNTDOWN_SOUND_MODE
 *
 * "perSecond" — play one tick at the start of each of the last 8 seconds
 *               (at 8, 7, 6, 5, 4, 3, 2, 1 remaining). Each tick is
 *               tick.mpeg stopped after ~0.5 s.
 * "clip"       — at the moment 8 seconds remain, start tick.mpeg once
 *               and let it run; stop on round end / unmount / tab hide.
 */
export const COUNTDOWN_SOUND_MODE: 'perSecond' | 'clip' = 'perSecond';

/** How long a single tick plays in perSecond mode (ms). */
const TICK_SINGLE_MS = 480;

/** Countdown volume — quieter than pop (0.8) and times-up. */
const COUNTDOWN_GAIN = 0.7;

const TICK_URL = '/sounds/tick.mpeg';

// Cached decoded buffer — null = not loaded, false = load failed
let _tickBuffer: AudioBuffer | null | false = null;
let _tickLoading: Promise<AudioBuffer | false> | null = null;

async function _loadTickBuffer(ac: AudioContext): Promise<AudioBuffer | false> {
  if (_tickBuffer !== null) return _tickBuffer;
  if (_tickLoading) return _tickLoading;
  _tickLoading = (async () => {
    try {
      const resp = await fetch(TICK_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      const decoded = await ac.decodeAudioData(ab);
      _tickBuffer = decoded;
      return decoded;
    } catch {
      _tickBuffer = false;
      return false;
    } finally {
      _tickLoading = null;
    }
  })();
  return _tickLoading;
}

// Active clip source (for stopCountdownClip / perSecond stop-after)
let _tickClipSource: AudioBufferSourceNode | null = null;
let _tickClipStopTimer: ReturnType<typeof setTimeout> | null = null;

function _clearTickStopTimer() {
  if (_tickClipStopTimer !== null) {
    clearTimeout(_tickClipStopTimer);
    _tickClipStopTimer = null;
  }
}

function _stopTickSource() {
  _clearTickStopTimer();
  if (_tickClipSource) {
    try { _tickClipSource.stop(); } catch { /* already ended */ }
    _tickClipSource = null;
  }
}

/** Fallback: generated short beep when tick.mpeg fails to load. */
function _playGeneratedTick(ac: AudioContext): void {
  const now = ac.currentTime + 0.005;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.value = 480;
  gain.gain.setValueAtTime(COUNTDOWN_GAIN * 0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + 0.30);
}

/**
 * playCountdownTick()
 *
 * "perSecond" mode helper. Plays tick.mpeg then stops it after ~0.5 s.
 * Any previous tick source is stopped first to avoid overlap.
 * Respects the global sound toggle.
 */
export function playCountdownTick(): void {
  if (isMuted()) return;
  const ac = getAC();
  if (!ac) return;

  _stopTickSource();

  void _loadTickBuffer(ac).then((buffer) => {
    if (isMuted()) return;
    if (!buffer) {
      _playGeneratedTick(ac);
      return;
    }
    if (ac.state === 'closed') return;
    if (ac.state === 'suspended') { void ac.resume(); }

    const gainNode = ac.createGain();
    gainNode.gain.value = COUNTDOWN_GAIN;
    gainNode.connect(ac.destination);

    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(gainNode);
    _tickClipSource = src;

    src.onended = () => {
      if (_tickClipSource === src) _tickClipSource = null;
    };

    src.start(0);

    // Stop after one beat (~0.5 s)
    _tickClipStopTimer = setTimeout(() => {
      _tickClipStopTimer = null;
      if (_tickClipSource === src) {
        try { src.stop(); } catch { /* */ }
        _tickClipSource = null;
      }
    }, TICK_SINGLE_MS);
  });
}

/**
 * playCountdownClip()
 *
 * "clip" mode helper. Starts tick.mpeg from the beginning once.
 * Any previous clip is stopped first.
 * Call stopCountdownClip() to stop early.
 * Respects the global sound toggle.
 */
export function playCountdownClip(): void {
  if (isMuted()) return;
  const ac = getAC();
  if (!ac) return;

  _stopTickSource();

  void _loadTickBuffer(ac).then((buffer) => {
    if (isMuted()) return;
    if (!buffer) {
      // No full-clip fallback — generated tick is too short; stay silent.
      return;
    }
    if (ac.state === 'closed') return;
    if (ac.state === 'suspended') { void ac.resume(); }

    const gainNode = ac.createGain();
    gainNode.gain.value = COUNTDOWN_GAIN;
    gainNode.connect(ac.destination);

    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.connect(gainNode);
    _tickClipSource = src;

    src.onended = () => {
      if (_tickClipSource === src) _tickClipSource = null;
    };

    src.start(0);
  });
}

/**
 * stopCountdownClip()
 *
 * Stop tick.mpeg immediately — call on early finish, round end, unmount,
 * route change, or tab hide.
 */
export function stopCountdownClip(): void {
  _stopTickSource();
}

// ─── Wrong-answer sound (Sound Bubbles wrong-tap cue) ────────────────────────
//
// wrong-answer.mpeg plays when the child taps a wrong bubble.
// Only one copy at a time; a new wrong tap restarts from the beginning.
// Played for at most WRONG_SOUND_MAX_SECONDS, with a 0.3-s gain fade-out at
// the end so it never cuts abruptly.  Volume 0.7 — quieter than the pop.
// Falls back to a generated two-note descending cue if the file cannot load.

/** Max duration of the wrong-answer sound in seconds. Easy to adjust. */
export const WRONG_SOUND_MAX_SECONDS = 1.5;

/** Fade-out duration at the end of the truncated clip (seconds). */
const WRONG_FADE_S = 0.3;

/** Volume — slightly quieter than the pop (0.8). */
const WRONG_GAIN = 0.7;

const WRONG_ANSWER_URL = '/sounds/wrong-answer.mpeg';

// Cached decoded buffer — null = not loaded, false = load failed
let _wrongAnswerBuffer: AudioBuffer | null | false = null;
let _wrongAnswerLoading: Promise<AudioBuffer | false> | null = null;

// Active source and gain node (for stop / restart)
let _wrongAnswerSource: AudioBufferSourceNode | null = null;
let _wrongAnswerGain:   GainNode | null = null;
let _wrongAnswerStopTimer: ReturnType<typeof setTimeout> | null = null;

async function _loadWrongAnswerBuffer(ac: AudioContext): Promise<AudioBuffer | false> {
  if (_wrongAnswerBuffer !== null) return _wrongAnswerBuffer;
  if (_wrongAnswerLoading)         return _wrongAnswerLoading;
  _wrongAnswerLoading = (async () => {
    try {
      const resp = await fetch(WRONG_ANSWER_URL);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      const decoded = await ac.decodeAudioData(ab);
      _wrongAnswerBuffer = decoded;
      return decoded;
    } catch {
      _wrongAnswerBuffer = false;
      return false;
    } finally {
      _wrongAnswerLoading = null;
    }
  })();
  return _wrongAnswerLoading;
}

/**
 * Stop any currently playing wrong-answer sound immediately.
 * Safe to call when nothing is playing.
 */
export function stopWrongAnswer(): void {
  if (_wrongAnswerStopTimer !== null) {
    clearTimeout(_wrongAnswerStopTimer);
    _wrongAnswerStopTimer = null;
  }
  if (_wrongAnswerSource) {
    try { _wrongAnswerSource.stop(); } catch { /* already ended */ }
    _wrongAnswerSource = null;
    _wrongAnswerGain   = null;
  }
}

/**
 * playWrongAnswer(maxSeconds?)
 *
 * Play /sounds/wrong-answer.mpeg for up to WRONG_SOUND_MAX_SECONDS.
 * - Stops any currently playing instance first (restart, not stack).
 * - Fades the gain to 0 over the last WRONG_FADE_S seconds so there is
 *   no abrupt cut-off.
 * - Falls back to a generated two-note descending cue if the file fails.
 * - Respects the global Sounds toggle and the audio unlock rule.
 * - Returns a Promise that resolves when the sound ends (or immediately on
 *   mute / error), so callers can queue speech after the sound.
 *
 * @param maxSeconds  How many seconds to play (default WRONG_SOUND_MAX_SECONDS).
 */
export function playWrongAnswer(maxSeconds = WRONG_SOUND_MAX_SECONDS): Promise<void> {
  // Stop whatever is playing (restart semantics)
  stopWrongAnswer();

  if (isMuted()) return Promise.resolve();
  const ac = getAC();
  if (!ac) return Promise.resolve();

  return new Promise<void>((resolve) => {
    void _loadWrongAnswerBuffer(ac).then((buffer) => {
      if (isMuted()) { resolve(); return; }
      if (!buffer) {
        // File failed — fall back to a generated two-note descending cue
        _playGeneratedWrongCue(ac);
        // Resolve after the generated cue duration (~0.7 s)
        setTimeout(resolve, 700);
        return;
      }
      if (ac.state === 'closed') { resolve(); return; }
      if (ac.state === 'suspended') { void ac.resume(); }

      const clampedMax = Math.max(0.1, maxSeconds);
      const fadeStart  = Math.max(0, clampedMax - WRONG_FADE_S);

      const gainNode = ac.createGain();
      gainNode.gain.setValueAtTime(WRONG_GAIN, ac.currentTime);
      gainNode.connect(ac.destination);

      // Schedule the fade-out
      if (fadeStart > 0) {
        gainNode.gain.setValueAtTime(WRONG_GAIN, ac.currentTime + fadeStart);
      }
      gainNode.gain.linearRampToValueAtTime(0.0001, ac.currentTime + clampedMax);

      const src = ac.createBufferSource();
      src.buffer = buffer;
      src.connect(gainNode);

      _wrongAnswerSource = src;
      _wrongAnswerGain   = gainNode;

      src.onended = () => {
        if (_wrongAnswerSource === src) {
          _wrongAnswerSource = null;
          _wrongAnswerGain   = null;
        }
        resolve();
      };

      try {
        src.start(0);
      } catch {
        _wrongAnswerSource = null;
        _wrongAnswerGain   = null;
        resolve();
        return;
      }

      // Schedule stop at clampedMax so we never play the full 3-s file
      _wrongAnswerStopTimer = setTimeout(() => {
        _wrongAnswerStopTimer = null;
        if (_wrongAnswerSource === src) {
          try { src.stop(); } catch { /* already ended */ }
          _wrongAnswerSource = null;
          _wrongAnswerGain   = null;
        }
        // resolve() is called by src.onended after stop()
      }, clampedMax * 1000 + 50); // +50 ms buffer for onended to fire
    });
  });
}

/** Fallback: generated two-note descending cue used when wrong-answer.mpeg fails. */
function _playGeneratedWrongCue(ac: AudioContext): void {
  const now = ac.currentTime + 0.005;

  const schedNote = (freq: number, t: number, dur: number) => {
    const osc  = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, now + t);
    gain.gain.linearRampToValueAtTime(0.12, now + t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + t + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now + t);
    osc.stop(now + t + dur + 0.02);
  };

  schedNote(330, 0.00, 0.28); // E4
  schedNote(247, 0.30, 0.32); // B3
}

// ─── Wrong-letter sound (Word Orbit wrong placement) ─────────────────────────
//
// Uses wrong-answer.mpeg (shared file) through a SEPARATE buffer cache and
// source ref so it never interferes with the Echo Galaxy playWrongAnswer().
// Volume 0.7.  Restart semantics: a new wrong placement stops the previous one.
// Falls back to the same generated two-note descending cue on load failure.

const WRONG_LETTER_GAIN = 0.7;

// Separate cache — never shared with _wrongAnswerBuffer
let _wrongLetterBuffer:  AudioBuffer | null | false = null;
let _wrongLetterLoading: Promise<AudioBuffer | false> | null = null;
let _wrongLetterSource:  AudioBufferSourceNode | null = null;
let _wrongLetterGain:    GainNode | null = null;

async function _loadWrongLetterBuffer(ac: AudioContext): Promise<AudioBuffer | false> {
  if (_wrongLetterBuffer !== null) return _wrongLetterBuffer;
  if (_wrongLetterLoading)         return _wrongLetterLoading;
  _wrongLetterLoading = (async () => {
    try {
      const resp = await fetch(WRONG_ANSWER_URL); // reuse same file
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      const decoded = await ac.decodeAudioData(ab);
      _wrongLetterBuffer = decoded;
      return decoded;
    } catch {
      _wrongLetterBuffer = false;
      return false;
    } finally {
      _wrongLetterLoading = null;
    }
  })();
  return _wrongLetterLoading;
}

/**
 * stopWrongLetter()
 * Stop any in-progress wrong-letter sound immediately.
 * Safe to call when nothing is playing.
 */
export function stopWrongLetter(): void {
  if (_wrongLetterSource) {
    try { _wrongLetterSource.stop(); } catch { /* already ended */ }
    _wrongLetterSource = null;
    _wrongLetterGain   = null;
  }
}

/**
 * playWrongLetter()
 *
 * Play wrong-answer.mpeg for Word Orbit wrong-slot placements (~1.8 s).
 * - Separate buffer cache from playWrongAnswer() — the two never interfere.
 * - Restart semantics: calling while already playing stops the old sound and
 *   starts a new one from the beginning (no voice stacking).
 * - Falls back to a generated two-note descending cue if the file fails.
 * - Respects the global Sounds toggle and the audio unlock rule.
 * - Returns a Promise that resolves when the sound ends (or immediately on
 *   mute / error), so callers can queue speech after the sound.
 */
export function playWrongLetter(): Promise<void> {
  // Restart semantics — stop whatever is playing first
  stopWrongLetter();

  if (isMuted()) return Promise.resolve();
  const ac = getAC();
  if (!ac) return Promise.resolve();

  return new Promise<void>((resolve) => {
    void _loadWrongLetterBuffer(ac).then((buffer) => {
      if (isMuted()) { resolve(); return; }
      if (!buffer) {
        // File failed — fall back to generated two-note descending cue
        _playGeneratedWrongCue(ac);
        setTimeout(resolve, 700);
        return;
      }
      if (ac.state === 'closed') { resolve(); return; }
      if (ac.state === 'suspended') { void ac.resume(); }

      const gainNode = ac.createGain();
      gainNode.gain.value = WRONG_LETTER_GAIN;
      gainNode.connect(ac.destination);

      const src = ac.createBufferSource();
      src.buffer = buffer;
      src.connect(gainNode);

      _wrongLetterSource = src;
      _wrongLetterGain   = gainNode;

      src.onended = () => {
        if (_wrongLetterSource === src) {
          _wrongLetterSource = null;
          _wrongLetterGain   = null;
        }
        resolve();
      };

      try {
        src.start(0);
      } catch {
        _wrongLetterSource = null;
        _wrongLetterGain   = null;
        resolve();
      }
    });
  });
}

// ─── Re-exports from existing game-sound modules ──────────────────────────────

export {
  playResultSound,
  playWinJingle,
  playSadSound,
  playNeutralChime,
  classifyResult,
  isSoundEnabled,
  setSoundEnabled,
  primeAudioContext,
  type ResultSoundType,
} from '../lib/resultSounds';

export {
  playTileWin,
  playTileWrong,
  playWordComplete,
  isOrbitSoundEnabled,
  setOrbitSoundEnabled,
  primeOrbitAudio,
} from '../lib/orbitSounds';
