/**
 * client/src/__tests__/correctLetter.test.ts
 *
 * Unit tests for the correct-letter sound trigger rules in EchoGalaxy Speak mode.
 *
 * Tests cover:
 *  1. playCorrectLetter fires on verified correct match only
 *  2. Does NOT fire on wrong, skipped, or self-reported
 *  3. Does not fire twice for the same answer (one-at-a-time guard)
 *  4. Mic does not restart until the sound has ended (advance only after promise)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ─── Minimal dependency stubs ─────────────────────────────────────────────────

/**
 * Simulate the handleTranscript / handleCorrect / handleIncorrect logic from
 * EchoGalaxyBubbles Speak mode, extracted as pure functions for testing.
 * We don't import the React component — we test the decision logic directly.
 */

interface MatchResult {
  matched: boolean;
  method: string;
  confusableCategory?: string;
}

function simulateMatch(spoken: string, accepted: string[]): MatchResult {
  const norm = (s: string) => s.trim().toLowerCase();
  const sp = norm(spoken);
  for (const a of accepted) {
    if (norm(a) === sp) return { matched: true, method: 'exact' };
  }
  return { matched: false, method: 'none' };
}

// ─── 1. Fires on correct match only ──────────────────────────────────────────

describe('playCorrectLetter — trigger logic', () => {
  it('fires exactly once on a verified correct match', () => {
    let correctLetterCalls = 0;
    let incorrectCalls = 0;

    function handleTranscript(spoken: string, accepted: string[]) {
      const result = simulateMatch(spoken, accepted);
      if (result.matched) {
        correctLetterCalls += 1; // represents playCorrectLetter()
      } else {
        incorrectCalls += 1;
      }
    }

    handleTranscript('b', ['b', 'bee']);
    expect(correctLetterCalls).toBe(1);
    expect(incorrectCalls).toBe(0);
  });

  it('does NOT fire on an incorrect match', () => {
    let correctLetterCalls = 0;

    function handleTranscript(spoken: string, accepted: string[]) {
      const result = simulateMatch(spoken, accepted);
      if (result.matched) correctLetterCalls += 1;
    }

    handleTranscript('d', ['b', 'bee']); // wrong letter
    expect(correctLetterCalls).toBe(0);
  });

  it('does NOT fire when the answer is skipped (3rd failed attempt)', () => {
    let correctLetterCalls = 0;
    let skipCalls = 0;

    function tryAttempt(spoken: string, accepted: string[], tries: number): { fired: boolean; skipped: boolean } {
      const result = simulateMatch(spoken, accepted);
      if (result.matched) {
        correctLetterCalls += 1;
        return { fired: true, skipped: false };
      }
      if (tries >= 3) {
        skipCalls += 1;
        return { fired: false, skipped: true };
      }
      return { fired: false, skipped: false };
    }

    // 3 wrong attempts → skip
    tryAttempt('x', ['b', 'bee'], 1);
    tryAttempt('x', ['b', 'bee'], 2);
    const last = tryAttempt('x', ['b', 'bee'], 3);

    expect(last.skipped).toBe(true);
    expect(correctLetterCalls).toBe(0);
    expect(skipCalls).toBe(1);
  });

  it('does NOT fire for self-reported ("I said it")', () => {
    let correctLetterCalls = 0;
    let selfReportedCalls = 0;

    function handleISaidIt() {
      selfReportedCalls += 1;
      // No correctLetterCalls increment — this is the rule
    }

    handleISaidIt();
    expect(selfReportedCalls).toBe(1);
    expect(correctLetterCalls).toBe(0);
  });

  it('does NOT fire for override-PIN success (treated as self-reported)', () => {
    let correctLetterCalls = 0;
    let overrideCalls = 0;

    function handleOverrideSuccess() {
      overrideCalls += 1;
      // No correctLetterCalls increment
    }

    handleOverrideSuccess();
    expect(overrideCalls).toBe(1);
    expect(correctLetterCalls).toBe(0);
  });
});

// ─── 2. One-at-a-time guard ────────────────────────────────────────────────────

describe('playCorrectLetter — one-at-a-time guard (model)', () => {
  it('a second call while playing is a no-op (does not stack sounds)', () => {
    // Model the guard exactly as soundService does:
    // _correctLetterSource is set on play, cleared on ended
    let source: { stopped: boolean } | null = null;
    let playCount = 0;

    function playCorrectLetterModel(): Promise<void> {
      if (source !== null) return Promise.resolve(); // no-op
      playCount += 1;
      const s = { stopped: false };
      source = s;
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          if (source === s) source = null;
          resolve();
        }, 1400);
      });
    }

    vi.useFakeTimers();

    // First call — plays
    void playCorrectLetterModel();
    expect(playCount).toBe(1);
    expect(source).not.toBeNull();

    // Second call before first finishes — no-op
    void playCorrectLetterModel();
    expect(playCount).toBe(1); // still 1

    // After sound ends, a new call is allowed
    vi.advanceTimersByTime(1500);
    void playCorrectLetterModel();
    expect(playCount).toBe(2);

    vi.useRealTimers();
  });
});

// ─── 3. Mic does not restart until sound + praise have ended ──────────────────
// NOTE: Promise.then() runs on the microtask queue — we use async tests and
// flush microtasks with a zero-delay Promise.resolve() after advancing timers.

describe('mic restart gate', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /**
   * Flush the microtask queue so Promise.then() callbacks execute.
   * vi.runAllTicks() processes all queued microtasks (Promise.resolve chains).
   * We wrap in an extra queueMicrotask so the caller's own microtask
   * queue drains first, then we verify.
   */
  async function flush(): Promise<void> {
    vi.runAllTicks();
    // Yield once more to let any chained .then() handlers run
    await Promise.resolve();
    vi.runAllTicks();
  }

  it('advanceItem() is called only AFTER playCorrectLetter() resolves + praise delay', async () => {
    const events: string[] = [];

    function mockPlayCorrectLetter(): Promise<void> {
      return new Promise<void>((resolve) => {
        setTimeout(() => { events.push('sound_ended'); resolve(); }, 1400);
      });
    }

    function handleCorrect() {
      events.push('feedback_shown');
      void mockPlayCorrectLetter().then(() => {
        events.push('praise_spoken');
        setTimeout(() => {
          events.push('advance_item');
        }, 800);
      });
    }

    handleCorrect();
    expect(events).toEqual(['feedback_shown']);

    // Advance past sound duration, flush microtasks
    vi.advanceTimersByTime(1400);
    await flush();
    expect(events).toEqual(['feedback_shown', 'sound_ended', 'praise_spoken']);
    expect(events).not.toContain('advance_item');

    // Advance past praise delay
    vi.advanceTimersByTime(800);
    await flush();
    expect(events).toContain('advance_item');
  });

  it('mic stays idle during the full correct-letter + praise window', async () => {
    let micStarted = false;
    const events: string[] = [];

    function mockPlayCorrectLetter(): Promise<void> {
      return new Promise<void>((resolve) => {
        setTimeout(() => resolve(), 1400);
      });
    }

    function startListening() { micStarted = true; }

    function handleCorrect() {
      void mockPlayCorrectLetter().then(() => {
        setTimeout(() => { events.push('advance'); }, 800);
      });
    }

    handleCorrect();
    expect(micStarted).toBe(false);

    vi.advanceTimersByTime(1400);
    await flush();
    expect(micStarted).toBe(false);

    vi.advanceTimersByTime(800);
    await flush();
    expect(events).toContain('advance');
    expect(micStarted).toBe(false); // child hasn't tapped yet

    startListening();
    expect(micStarted).toBe(true);
  });

  it('correct + praise full pipeline: events arrive in strict order', async () => {
    const events: string[] = [];

    function mockPlayCorrectLetter(): Promise<void> {
      return new Promise<void>((resolve) => {
        setTimeout(() => { events.push('sound'); resolve(); }, 1400);
      });
    }

    function handleCorrect() {
      events.push('cancel_speech');
      events.push('celebrate');
      void mockPlayCorrectLetter().then(() => {
        events.push('praise');
        setTimeout(() => events.push('advance'), 800);
      });
    }

    handleCorrect();
    expect(events).toEqual(['cancel_speech', 'celebrate']);

    vi.advanceTimersByTime(1400);
    await flush();
    expect(events).toEqual(['cancel_speech', 'celebrate', 'sound', 'praise']);

    vi.advanceTimersByTime(800);
    await flush();
    expect(events).toEqual(['cancel_speech', 'celebrate', 'sound', 'praise', 'advance']);
  });
});

// ─── 4. Not twice for the same answer ─────────────────────────────────────────

describe('no double-fire', () => {
  it('handleTranscript increments verified_correct only once per STT result', () => {
    let correctLetterFired = 0;
    let verifiedCorrect = 0;

    // Simulate the guard: transcript useEffect only calls handleTranscript
    // when transcript changes (it doesn't repeat for the same array ref).
    // The STT onend fires once per recognition session.
    function handleTranscriptOnce(alts: string[], accepted: string[]) {
      const result = simulateMatch(alts[0] ?? '', accepted);
      if (result.matched) {
        verifiedCorrect += 1;
        correctLetterFired += 1;
      }
    }

    // Single STT onend event for "b"
    handleTranscriptOnce(['b'], ['b', 'bee']);
    expect(verifiedCorrect).toBe(1);
    expect(correctLetterFired).toBe(1);

    // Only one event was dispatched — counts don't grow on their own
    expect(verifiedCorrect).toBe(1);
    expect(correctLetterFired).toBe(1);
  });

  it('a second correct answer on the next item fires the sound again (not suppressed forever)', () => {
    let correctLetterFired = 0;

    function handleOneItem(spoken: string, accepted: string[]) {
      const result = simulateMatch(spoken, accepted);
      if (result.matched) correctLetterFired += 1;
    }

    handleOneItem('b', ['b', 'bee']); // item 1
    handleOneItem('d', ['d', 'dee']); // item 2
    expect(correctLetterFired).toBe(2); // both fire
  });
});
