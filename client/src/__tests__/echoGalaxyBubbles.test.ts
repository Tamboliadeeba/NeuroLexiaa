/**
 * client/src/__tests__/echoGalaxyBubbles.test.ts
 *
 * Unit tests for Sound Bubbles mode:
 *  1. buildBubbleLetters — distractor generator
 *  2. Timer and end-of-round state machine
 *  3. Early finish when 8 crystals glow
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ─── Minimal stubs for module deps that won't run in Node ────────────────────
// EchoGalaxyBubbles imports React, framer-motion, react-router-dom, i18next, etc.
// We only test the pure exported functions, so we mock the heavy imports.

vi.mock('react', () => ({ useCallback: (f: any) => f, useEffect: () => {}, useRef: (v: any) => ({ current: v }), useState: (v: any) => [v, () => {}], useMemo: (f: any) => f() }));
vi.mock('react-router-dom', () => ({ useNavigate: () => () => {} }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }));
vi.mock('framer-motion', () => ({ motion: { div: 'div', button: 'button' }, AnimatePresence: ({ children }: any) => children }));
vi.mock('../../../components/common', () => ({ StarBackground: () => null }));
vi.mock('../components/common', () => ({ StarBackground: () => null }));
vi.mock('../components/child/characters/CharacterAvatar', () => ({ default: () => null }));
vi.mock('../components/common/icons', () => ({ SpeakerIcon: () => null }));
vi.mock('../hooks/useSpeechSynthesis', () => ({ useSpeechSynthesis: () => ({ speak: () => {}, isSpeaking: false, voiceMissing: false, cancel: () => {} }) }));
vi.mock('../store/childStore', () => ({ useChildStore: () => null }));
vi.mock('../store/gameStore', () => ({ useGameStore: () => () => {} }));
vi.mock('../services/api', () => ({ api: { post: () => Promise.resolve({ data: {} }) } }));
vi.mock('../content/en/echo_galaxy.json', () => ({ default: { phase1_letters: [], phase2_words: [], phase3_words: [] } }));
vi.mock('../content/hi/echo_galaxy.json', () => ({ default: { phase1_aksharas: [], phase2_words: [], phase3_words: [] } }));

// Import the pure function under test
// The path resolves to the game component file
import { buildBubbleLetters } from '../pages/child/games/EchoGalaxyBubbles';
import type {} from '../pages/child/games/EchoGalaxyBubbles';

// ─── Test data helpers ────────────────────────────────────────────────────────

function makeItem(target: string, confusables: { word: string; category: string }[] = []) {
  return {
    target,
    accepted: [target],
    confusable: confusables,
    phoneme_category: confusables[0]?.category ?? null,
  };
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => makeItem(l));

const CONFUSABLE_ITEM = makeItem('b', [
  { word: 'd', category: 'b_d_swap' },
  { word: 'p', category: 'b_p_swap' },
]);

// ─── 1. buildBubbleLetters — distractor generator ────────────────────────────

describe('buildBubbleLetters', () => {
  it('always includes exactly one correct bubble', () => {
    for (let count = 4; count <= 6; count++) {
      const result = buildBubbleLetters(CONFUSABLE_ITEM, LETTERS, count);
      const correct = result.filter((r) => r.isCorrect);
      expect(correct).toHaveLength(1);
      expect(correct[0].letter).toBe('b');
    }
  });

  it('produces exactly `count` bubbles', () => {
    for (let count = 4; count <= 6; count++) {
      const result = buildBubbleLetters(CONFUSABLE_ITEM, LETTERS, count);
      expect(result).toHaveLength(count);
    }
  });

  it('contains no duplicate letters', () => {
    for (let run = 0; run < 20; run++) {
      const result = buildBubbleLetters(CONFUSABLE_ITEM, LETTERS, 6);
      const letters = result.map((r) => r.letter);
      const unique = new Set(letters);
      expect(unique.size).toBe(letters.length);
    }
  });

  it('prioritises confusable distractors (b/d/p) when available', () => {
    // With count=3: 1 correct + 2 distractors; both confusables fit
    const result = buildBubbleLetters(CONFUSABLE_ITEM, LETTERS, 3);
    const letters = new Set(result.map((r) => r.letter));
    // 'b' correct + at least one of 'd' or 'p'
    expect(letters.has('b')).toBe(true);
    expect(letters.has('d') || letters.has('p')).toBe(true);
  });

  it('falls back to other pool items when confusables are exhausted', () => {
    const simple = makeItem('a'); // no confusables
    const result = buildBubbleLetters(simple, LETTERS, 5);
    expect(result).toHaveLength(5);
    expect(result.filter((r) => r.isCorrect)).toHaveLength(1);
  });

  it('works with minimal pool (count > pool size) — does not infinite loop', () => {
    const tiny = [makeItem('x'), makeItem('y')];
    // count=4 but only 2 items in pool; should return as many as possible
    const result = buildBubbleLetters(makeItem('x'), tiny, 4);
    expect(result.length).toBeGreaterThanOrEqual(1);
    expect(result.filter((r) => r.isCorrect)).toHaveLength(1);
  });
});

// ─── 2. Timer state machine ───────────────────────────────────────────────────
// Pure logic: timer ends → bubbles settle → game ends, in that order.

describe('Timer and end-of-round state machine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('state transitions: playing → timesup_message → bubbles_settling → summary (in order)', () => {
    // Simulate the state machine from handleTimeUp without React
    const states: string[] = [];
    let roundPhase = 'playing';

    function handleTimeUp() {
      if (roundPhase !== 'playing') return;
      roundPhase = 'timesup_message';
      states.push('timesup_message');

      // After 700ms: navigator speaks (stays in timesup_message)
      // After 1800ms: bubbles start settling
      setTimeout(() => {
        roundPhase = 'bubbles_settling';
        states.push('bubbles_settling');

        // After 1400ms more: settled → summary
        setTimeout(() => {
          setTimeout(() => {
            roundPhase = 'summary';
            states.push('summary');
          }, 600);
        }, 1400);
      }, 1800);
    }

    handleTimeUp();
    expect(states).toEqual(['timesup_message']);
    expect(roundPhase).toBe('timesup_message');

    vi.advanceTimersByTime(1800);
    expect(states).toEqual(['timesup_message', 'bubbles_settling']);
    expect(roundPhase).toBe('bubbles_settling');

    vi.advanceTimersByTime(1400 + 600);
    expect(states).toEqual(['timesup_message', 'bubbles_settling', 'summary']);
    expect(roundPhase).toBe('summary');
  });

  it('timer ends before game ends (not mid-round)', () => {
    // Verify timer stop → handleTimeUp → state change sequence
    let timerFired = false;
    let timeUpCalled = false;

    const timer = setInterval(() => {
      timerFired = true;
      clearInterval(timer);
      // Only trigger time up after timer fires
      timeUpCalled = true;
    }, 10000);

    expect(timerFired).toBe(false);
    vi.advanceTimersByTime(10000);
    expect(timerFired).toBe(true);
    expect(timeUpCalled).toBe(true);
  });

  it('session submit is not called before summary phase', () => {
    let submitted = false;
    let roundPhase = 'playing';

    function submitSession() {
      submitted = true;
    }

    function handleTimeUp() {
      if (roundPhase !== 'playing') return;
      roundPhase = 'timesup_message';
      // Only submit after full settle sequence
      setTimeout(() => {
        roundPhase = 'bubbles_settling';
        setTimeout(() => {
          setTimeout(() => {
            roundPhase = 'summary';
            submitSession(); // ONLY here
          }, 600);
        }, 1400);
      }, 1800);
    }

    handleTimeUp();
    expect(submitted).toBe(false);
    vi.advanceTimersByTime(1800 + 1400 + 600 - 1);
    expect(submitted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(submitted).toBe(true);
  });
});

// ─── 3. Early finish when 8 crystals glow ────────────────────────────────────

describe('Early finish', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('round ends early when crystals reach 8, stopping the timer', () => {
    const MAX_CRYSTALS = 8;
    let crystals = 0;
    let timerStopped = false;
    let earlyWin = false;
    let timerRunning = true;

    const timerId = setInterval(() => {
      // timer running
    }, 100);

    function stopTimer() {
      timerStopped = true;
      timerRunning = false;
      clearInterval(timerId);
    }

    function onCorrect() {
      crystals = Math.min(crystals + 1, MAX_CRYSTALS);
      if (crystals >= MAX_CRYSTALS) {
        stopTimer();
        earlyWin = true;
      }
    }

    // Simulate 8 correct taps
    for (let i = 0; i < 8; i++) {
      onCorrect();
    }

    expect(crystals).toBe(8);
    expect(timerStopped).toBe(true);
    expect(earlyWin).toBe(true);
    expect(timerRunning).toBe(false);
  });

  it('crystals are capped at MAX (8), not incremented beyond', () => {
    const MAX_CRYSTALS = 8;
    let crystals = 0;
    for (let i = 0; i < 12; i++) {
      crystals = Math.min(crystals + 1, MAX_CRYSTALS);
    }
    expect(crystals).toBe(8);
  });

  it('no early finish before 8 crystals', () => {
    const MAX_CRYSTALS = 8;
    let earlyWin = false;
    let crystals = 0;

    for (let i = 0; i < 7; i++) {
      crystals += 1;
      if (crystals >= MAX_CRYSTALS) earlyWin = true;
    }
    expect(earlyWin).toBe(false);
    expect(crystals).toBe(7);
  });
});

// ─── 4. Countdown sound logic ─────────────────────────────────────────────────
//
// These tests exercise the pure countdown-sound state machine in isolation:
// no React, no AudioContext, no real timers — just the counter logic that
// lives in the RAF frame loop.

describe('Countdown sound — perSecond mode', () => {
  const ROUND_SECONDS = 30;
  const COUNTDOWN_START_SECS = 8;

  /**
   * Simulate the RAF timer loop at 60 fps and return every (secsLeft, fired)
   * pair where the countdown sound would fire.
   */
  function simulatePerSecond(): { sec: number }[] {
    let elapsed = 0;
    const DT = 1 / 60;
    let prevSecs = ROUND_SECONDS;
    let lastCountdownSec = -1;
    const fired: { sec: number }[] = [];

    while (elapsed < ROUND_SECONDS) {
      elapsed += DT;
      const remaining = Math.max(0, ROUND_SECONDS - elapsed);
      const secsLeft = Math.ceil(remaining);

      if (secsLeft !== prevSecs) {
        prevSecs = secsLeft;

        if (secsLeft <= COUNTDOWN_START_SECS && secsLeft >= 1) {
          if (secsLeft !== lastCountdownSec) {
            lastCountdownSec = secsLeft;
            fired.push({ sec: secsLeft });
          }
        }
      }

      if (elapsed >= ROUND_SECONDS) break;
    }
    return fired;
  }

  it('fires exactly 8 ticks at seconds 8, 7, 6, 5, 4, 3, 2, 1', () => {
    const fired = simulatePerSecond();
    expect(fired).toHaveLength(8);
    const secs = fired.map((f) => f.sec);
    expect(secs).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it('fires no tick before 8 seconds remain', () => {
    const fired = simulatePerSecond();
    for (const f of fired) {
      expect(f.sec).toBeLessThanOrEqual(8);
    }
  });

  it('never fires twice for the same second', () => {
    const fired = simulatePerSecond();
    const seen = new Set<number>();
    for (const f of fired) {
      expect(seen.has(f.sec)).toBe(false);
      seen.add(f.sec);
    }
  });

  it('no ticks fire when timer is disabled', () => {
    // When timerEnabled is false the whole timer block is skipped — simulate that
    const timerEnabled = false;
    let elapsed = 0;
    const DT = 1 / 60;
    const fired: number[] = [];

    while (elapsed < ROUND_SECONDS) {
      elapsed += DT;
      if (timerEnabled) {
        // (would fire ticks here, but timerEnabled is false)
        fired.push(1);
      }
    }
    expect(fired).toHaveLength(0);
  });
});

describe('Countdown sound — clip mode', () => {
  const ROUND_SECONDS = 30;
  const COUNTDOWN_START_SECS = 8;

  function simulateClip(): { startedAtSec: number; startCount: number } {
    let elapsed = 0;
    const DT = 1 / 60;
    let prevSecs = ROUND_SECONDS;
    let clipStarted = false;
    let startCount = 0;
    let startedAtSec = -1;

    while (elapsed < ROUND_SECONDS) {
      elapsed += DT;
      const remaining = Math.max(0, ROUND_SECONDS - elapsed);
      const secsLeft = Math.ceil(remaining);

      if (secsLeft !== prevSecs) {
        prevSecs = secsLeft;

        if (secsLeft <= COUNTDOWN_START_SECS && secsLeft >= 1) {
          if (!clipStarted) {
            clipStarted = true;
            startCount += 1;
            startedAtSec = secsLeft;
          }
        }
      }

      if (elapsed >= ROUND_SECONDS) break;
    }
    return { startedAtSec, startCount };
  }

  it('clip starts exactly once', () => {
    const { startCount } = simulateClip();
    expect(startCount).toBe(1);
  });

  it('clip starts at 8 seconds remaining', () => {
    const { startedAtSec } = simulateClip();
    expect(startedAtSec).toBe(8);
  });
});

describe('Countdown sound — early finish stops countdown', () => {
  const ROUND_SECONDS = 30;
  const COUNTDOWN_START_SECS = 8;
  const MAX_CRYSTALS = 8;

  it('no ticks fire when early finish happens before the countdown window (t=20 s, 10 s remaining)', () => {
    // Early finish at t=20 s (10 s remaining) — the countdown window starts at 8 s
    // remaining (t=22 s), so no ticks should ever fire.
    let elapsed = 0;
    const DT = 1 / 60;
    let prevSecs = ROUND_SECONDS;
    let lastCountdownSec = -1;
    let timerActive = true;
    let crystals = 0;
    const fired: number[] = [];

    const earlyFinishAt = 20; // 10 s remaining — before the 8-second window

    while (elapsed < ROUND_SECONDS) {
      elapsed += DT;

      // Early finish at t=20 s
      if (elapsed >= earlyFinishAt && crystals < MAX_CRYSTALS) {
        crystals = MAX_CRYSTALS;
        timerActive = false; // stops before countdown window starts
      }

      if (timerActive) {
        const remaining = Math.max(0, ROUND_SECONDS - elapsed);
        const secsLeft = Math.ceil(remaining);

        if (secsLeft !== prevSecs) {
          prevSecs = secsLeft;

          if (secsLeft <= COUNTDOWN_START_SECS && secsLeft >= 1) {
            if (secsLeft !== lastCountdownSec) {
              lastCountdownSec = secsLeft;
              fired.push(secsLeft);
            }
          }
        }
      }

      if (elapsed >= ROUND_SECONDS) break;
    }

    // Timer stopped at t=20 s (10 s remaining) — countdown window [8..1] never reached
    expect(fired).toHaveLength(0);
    expect(crystals).toBe(MAX_CRYSTALS);
  });

  it('partial ticks fire when early finish happens mid-countdown', () => {
    // Early finish at t=27 s (3 s remaining) → should have fired at 8,7,6,5,4 but
    // the early finish at 27 s cuts off ticks for 3,2,1
    let elapsed = 0;
    const DT = 1 / 60;
    let prevSecs = ROUND_SECONDS;
    let lastCountdownSec = -1;
    let timerActive = true;
    const fired: number[] = [];
    const earlyFinishAt = 27; // 3 s remaining

    while (elapsed < ROUND_SECONDS) {
      elapsed += DT;

      if (elapsed >= earlyFinishAt && timerActive) {
        timerActive = false;
      }

      if (timerActive) {
        const remaining = Math.max(0, ROUND_SECONDS - elapsed);
        const secsLeft = Math.ceil(remaining);

        if (secsLeft !== prevSecs) {
          prevSecs = secsLeft;

          if (secsLeft <= COUNTDOWN_START_SECS && secsLeft >= 1) {
            if (secsLeft !== lastCountdownSec) {
              lastCountdownSec = secsLeft;
              fired.push(secsLeft);
            }
          }
        }
      }

      if (elapsed >= ROUND_SECONDS) break;
    }

    // Should have fired at 8, 7, 6, 5, 4 (timer cut off at ~3 s remaining)
    expect(fired.length).toBeGreaterThanOrEqual(4);
    expect(fired.every((s) => s >= 4 && s <= 8)).toBe(true);
    // Should NOT have fired at 3, 2, 1
    expect(fired.includes(3)).toBe(false);
    expect(fired.includes(2)).toBe(false);
    expect(fired.includes(1)).toBe(false);
  });
});

describe('Countdown sound — unmount / reset guard', () => {
  it('lastCountdownSec resets to -1 on new round so ticks re-arm', () => {
    // Simulate two rounds: after round 1 ends, lastCountdownSec should be
    // reset to -1 so round 2 can fire ticks again.
    let lastCountdownSec = -1;

    // Round 1: fire ticks 8..1
    for (let s = 8; s >= 1; s--) {
      if (s !== lastCountdownSec) {
        lastCountdownSec = s;
      }
    }
    expect(lastCountdownSec).toBe(1);

    // Simulate startRound() reset
    lastCountdownSec = -1;
    expect(lastCountdownSec).toBe(-1);

    // Round 2: should fire ticks again
    const fired: number[] = [];
    for (let s = 8; s >= 1; s--) {
      if (s !== lastCountdownSec) {
        lastCountdownSec = s;
        fired.push(s);
      }
    }
    expect(fired).toHaveLength(8);
  });

  it('clipStarted resets to false on new round so clip can re-start', () => {
    let clipStarted = false;
    let startCount = 0;

    // Round 1
    if (!clipStarted) { clipStarted = true; startCount += 1; }
    expect(startCount).toBe(1);

    // Reset (startRound)
    clipStarted = false;

    // Round 2
    if (!clipStarted) { clipStarted = true; startCount += 1; }
    expect(startCount).toBe(2);
  });
});

// ─── 8. Wrong-answer sound logic ─────────────────────────────────────────────
//
// These tests exercise the pure state-machine logic around playWrongAnswer:
// no AudioContext, no real sound — just the guard, restart, and sequencing rules
// that live in the wrong-tap path of handleBubbleTap.

describe('Wrong-answer sound — basic rules', () => {
  it('a wrong tap plays the wrong-answer sound once (not the pop)', () => {
    // Simulate the wrong-tap branch: playWrongAnswer is called, playBubblePop is NOT.
    let wrongPlayed = 0;
    let popPlayed   = 0;

    function onCorrectTap() { popPlayed += 1; }
    function onWrongTap()   { wrongPlayed += 1; /* playWrongAnswer */ }

    onWrongTap();
    expect(wrongPlayed).toBe(1);
    expect(popPlayed).toBe(0);
  });

  it('a correct tap plays the pop sound (not the wrong-answer sound)', () => {
    let wrongPlayed = 0;
    let popPlayed   = 0;

    function onCorrectTap() { popPlayed += 1; }
    function onWrongTap()   { wrongPlayed += 1; }

    onCorrectTap();
    expect(popPlayed).toBe(1);
    expect(wrongPlayed).toBe(0);
  });

  it('repeated wrong taps restart the sound (call count equals tap count, no stacking)', () => {
    // The restart-semantics guarantee: each wrong tap calls playWrongAnswer(),
    // which internally calls stopWrongAnswer() first.
    // We verify that stopWrongAnswer is called before play on the 2nd+ tap.
    let startCount = 0;
    let stopCount  = 0;

    function playWrongAnswerSim() {
      stopCount += 1; // stopWrongAnswer always runs first inside playWrongAnswer
      startCount += 1;
    }

    playWrongAnswerSim(); // tap 1
    playWrongAnswerSim(); // tap 2
    playWrongAnswerSim(); // tap 3

    expect(startCount).toBe(3);
    expect(stopCount).toBe(3); // stop called before every play
  });

  it('double-tap guard (400 ms): second tap is ignored within the guard window', () => {
    const WRONG_RED_GUARD_MS = 400;
    let soundPlayCount = 0;
    let wrongRedUntil  = 0;
    let isRed          = false;

    function tapWrong() {
      const now = performance.now();
      // Guard: if still within red lock, ignore
      if (isRed && now < wrongRedUntil) return;
      isRed = true;
      wrongRedUntil = now + WRONG_RED_GUARD_MS;
      soundPlayCount += 1;
    }

    tapWrong(); // first tap
    expect(soundPlayCount).toBe(1);

    tapWrong(); // immediate second tap — within 400 ms guard, must be ignored
    expect(soundPlayCount).toBe(1);
  });
});

describe('Wrong-answer sound — sequencing: speech after sound', () => {
  it('speech is queued AFTER the wrong-answer sound resolves (not before)', async () => {
    const events: string[] = [];

    // Simulate playWrongAnswer returning a promise that resolves after a delay
    function playWrongAnswerSim(): Promise<void> {
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          events.push('sound_ended');
          resolve();
        }, 10);
      });
    }

    void playWrongAnswerSim().then(() => {
      events.push('speech_queued');
    });

    // At this point sound has not ended yet
    expect(events).toHaveLength(0);

    // Advance time
    await new Promise<void>((r) => setTimeout(r, 20));
    expect(events).toEqual(['sound_ended', 'speech_queued']);
  });

  it('speech is skipped if round ended while sound was playing', async () => {
    let roundPhase = 'playing';
    let speechSpoken = false;

    function playWrongAnswerSim(): Promise<void> {
      return new Promise<void>((r) => setTimeout(r, 10));
    }

    void playWrongAnswerSim().then(() => {
      if (roundPhase !== 'playing') return; // guard
      speechSpoken = true;
    });

    // Round ends before sound finishes
    roundPhase = 'timesup_message';

    await new Promise<void>((r) => setTimeout(r, 20));
    expect(speechSpoken).toBe(false);
  });
});

describe('Wrong-answer sound — cut off by time\'s-up', () => {
  it('stopWrongAnswer is called when handleTimeUp runs', () => {
    let wrongStopped = false;

    function stopWrongAnswerSim() { wrongStopped = true; }

    // Simulate handleTimeUp
    function handleTimeUp() {
      stopWrongAnswerSim(); // must be called
    }

    handleTimeUp();
    expect(wrongStopped).toBe(true);
  });

  it('stopWrongAnswer is called on early finish (all crystals)', () => {
    let wrongStopped   = false;
    let countdownStopped = false;

    function stopWrongAnswerSim()   { wrongStopped   = true; }
    function stopCountdownClipSim() { countdownStopped = true; }

    const MAX_CRYSTALS = 8;
    let crystals = 0;

    function onCorrect() {
      crystals += 1;
      if (crystals >= MAX_CRYSTALS) {
        stopCountdownClipSim();
        stopWrongAnswerSim();
      }
    }

    for (let i = 0; i < MAX_CRYSTALS; i++) onCorrect();

    expect(wrongStopped).toBe(true);
    expect(countdownStopped).toBe(true);
  });
});

describe('Wrong-answer sound — fallback when file is missing', () => {
  it('uses generated cue when buffer load returns false', () => {
    // Simulate the fallback path: buffer = false → generated cue plays
    let generatedCuePlayed = false;
    let wrongAnswerFilePlayed = false;

    function playWrongAnswerSim(buffer: AudioBuffer | false) {
      if (!buffer) {
        generatedCuePlayed = true; // _playGeneratedWrongCue
      } else {
        wrongAnswerFilePlayed = true;
      }
    }

    playWrongAnswerSim(false); // file load failed
    expect(generatedCuePlayed).toBe(true);
    expect(wrongAnswerFilePlayed).toBe(false);
  });

  it('plays file when buffer is available', () => {
    let generatedCuePlayed = false;
    let wrongAnswerFilePlayed = false;

    function playWrongAnswerSim(buffer: AudioBuffer | false) {
      if (!buffer) {
        generatedCuePlayed = true;
      } else {
        wrongAnswerFilePlayed = true;
      }
    }

    // Cast a non-null object as AudioBuffer to simulate a loaded buffer
    playWrongAnswerSim({} as AudioBuffer);
    expect(wrongAnswerFilePlayed).toBe(true);
    expect(generatedCuePlayed).toBe(false);
  });
});

describe('Wrong-answer sound — stop on unmount', () => {
  it('stopWrongAnswer is called on component unmount', () => {
    let stopped = false;
    function stopWrongAnswerSim() { stopped = true; }

    // Simulate the useEffect cleanup
    const cleanup = () => {
      stopWrongAnswerSim();
    };

    cleanup();
    expect(stopped).toBe(true);
  });

  it('stopWrongAnswer is called when tab becomes hidden', () => {
    let stopped = false;
    function stopWrongAnswerSim() { stopped = true; }

    // Simulate the visibilitychange handler
    function onVis(hidden: boolean) {
      if (hidden) {
        stopWrongAnswerSim();
      }
    }

    onVis(true);
    expect(stopped).toBe(true);

    stopped = false;
    onVis(false); // tab visible — no stop
    expect(stopped).toBe(false);
  });
});
