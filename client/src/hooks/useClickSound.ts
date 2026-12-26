/**
 * useClickSound.ts
 *
 * Attaches a single 'pointerdown' listener to the child portal root element
 * (identified by [data-child-portal]).  When the pointer lands on any
 * interactive element — button, [role=button], a, [data-click-sound] — it
 * plays the click sound once, unless that element (or an ancestor) carries
 * [data-no-click-sound].
 *
 * This approach means no individual component needs to import playClick():
 * the effect is global across the entire child portal through event bubbling.
 *
 * Usage:
 *   Mount once inside ChildPortalRoot (or any single wrapper component that
 *   is an ancestor of all child portal screens) and pass the wrapper's ref:
 *
 *     const ref = useRef<HTMLDivElement>(null);
 *     useClickSound(ref);
 *     return <div ref={ref} data-child-portal> ... </div>;
 */

import { useEffect, type RefObject } from 'react';
import { playClick, primeAudio } from '../services/soundService';

/** Selector for elements that should produce a click sound. */
const INTERACTIVE = [
  'button',
  '[role="button"]',
  'a[href]',
  '[data-click-sound]',
].join(', ');

export function useClickSound(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    function handlePointerDown(e: PointerEvent): void {
      // Satisfy browser autoplay policy on every gesture
      primeAudio();

      const target = e.target as Element | null;
      if (!target) return;

      // Walk up to see if the target is inside an opt-out zone
      if (target.closest('[data-no-click-sound]')) return;

      // Walk up to see if the target is (or is inside) an interactive element
      const interactive = target.closest(INTERACTIVE);
      if (!interactive) return;

      playClick();
    }

    root.addEventListener('pointerdown', handlePointerDown, { capture: true });
    return () => {
      root.removeEventListener('pointerdown', handlePointerDown, { capture: true });
    };
  }, [rootRef]);
}
