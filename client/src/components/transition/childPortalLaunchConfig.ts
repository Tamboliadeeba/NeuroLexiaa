/**
 * childPortalLaunchConfig.ts
 *
 * ALL tunables for the child-portal rocket launch transition in one place.
 * Change any value here; nothing else needs to be touched.
 *
 * ─── How to customise ────────────────────────────────────────────────────────
 *
 * Rocket angle
 *   Set ROCKET_ANGLE_MODE to a fixed number (degrees, e.g. 50) instead of
 *   "follow-path" if you want a constant tilt regardless of path direction.
 *   "follow-path" keeps the nose pointing along the direction of travel.
 *
 * Rocket speed
 *   LAUNCH_MS controls how long the rocket is in flight.  Shorter = faster.
 *   The easing is cubic ease-in (accelerates throughout).
 *   TOTAL_MS should always be ≥ WARP_END_MS + REVEAL_MS.
 *
 * Portal colours
 *   PORTAL_COLORS is a tuple [outerColor, innerColor].  Both accept any CSS
 *   colour string.  The outer ring spins clockwise, the inner counter-clockwise.
 *
 * Disabling the portal ring
 *   Set SHOW_PORTAL_RING = false to skip the ring and label entirely.
 *   The rocket still flies the same path; it just does not pass through a ring.
 */

// ─── Sequence timing (all in milliseconds from the moment the click fires) ────
// All values scaled ×(5000/2300 ≈ 2.17) from the original 2.3 s sequence so
// every phase keeps the same proportions at 5 s total.

/** Total wall-clock time from click to overlay-removed (5 s). */
export const TOTAL_MS = 5000;

/** Duration of the rocket flight (enters bottom-left, exits top-right). */
export const LAUNCH_MS = 2200;

/**
 * When the portal ring starts opening (ms from click).
 * Must be < LAUNCH_MS so the ring is visible when the rocket arrives.
 */
export const PORTAL_OPEN_AT_MS = 650;

/** When warp-speed star-streaks begin (ms from click). */
export const WARP_START_MS = 2200;

/**
 * When React.navigate() is called (ms from click).
 * The overlay must be fully opaque at this point so no white flash.
 * Must be > WARP_START_MS and < WARP_END_MS.
 */
export const PAGE_SWAP_AT_MS = 3050;

/** When warp effect ends and the overlay begins fading out (ms from click). */
export const WARP_END_MS = 4130;

/** Duration of the final fade-out that reveals the child portal (ms). */
export const REVEAL_MS = 870;

// ─── Rocket dimensions ────────────────────────────────────────────────────────

/**
 * Rocket height as a fraction of viewport height.
 * Responsive: desktop ≥ 640 px wide uses DESKTOP value, mobile uses MOBILE.
 */
export const ROCKET_SIZE_VH = { DESKTOP: 0.20, MOBILE: 0.14 };

// ─── Rocket path ──────────────────────────────────────────────────────────────

/**
 * Start point in viewport fractions [x, y].
 * Negative values are off-screen.
 * The rocket centre starts here; at t=0 it is completely outside the viewport.
 */
export const ROCKET_START: [number, number] = [-0.12, 1.10];

/**
 * End point in viewport fractions [x, y].
 * Values > 1 (or < 0) are off-screen.
 * The rocket centre ends here; at t=1 it is completely outside the viewport.
 */
export const ROCKET_END: [number, number] = [1.12, -0.10];

/**
 * Angle mode.
 * "follow-path"  → rotate nose to match travel direction (recommended).
 * number         → fixed clockwise degrees from north (e.g. 45 for diagonal).
 */
export const ROCKET_ANGLE_MODE: 'follow-path' | number = 'follow-path';

// ─── Portal ring ──────────────────────────────────────────────────────────────

/** Show the spinning portal ring at screen centre. */
export const SHOW_PORTAL_RING = true;

/**
 * Diameter of the portal ring as a fraction of Math.min(vw, vh).
 * 0.38 ≈ 38 vmin.
 */
export const PORTAL_SIZE_VMIN = 0.38;

/**
 * Colours for the two spinning rings.
 * [0] = outer ring (clockwise), [1] = inner ring (counter-clockwise).
 */
export const PORTAL_COLORS: [string, string] = ['#9b5de5', '#00c8ff'];

// ─── Sound ────────────────────────────────────────────────────────────────────

/**
 * Whether sound is on by default.
 * Overridden by the existing global Sounds toggle (neurolexia_sounds_enabled).
 */
export const SOUND_ENABLED_DEFAULT = true;

// ─── Particle system ─────────────────────────────────────────────────────────

/** Pool size — increase for richer exhaust on desktop, decrease for perf. */
export const PARTICLE_POOL_SIZE = { DESKTOP: 120, MOBILE: 60 };

// ─── Watchdog ─────────────────────────────────────────────────────────────────

/**
 * Hard upper bound (ms).  If the transition has not completed by this time,
 * the overlay is force-removed and the child portal is shown regardless.
 * Extended to 12 s to accommodate the longer 5 s transition.
 */
export const WATCHDOG_MS = 12000;

/**
 * How long to wait for the destination route to be "ready" before giving up
 * and showing it anyway (with a possible error state).
 */
export const ROUTE_READY_TIMEOUT_MS = 4000;

// ─── Skip button ──────────────────────────────────────────────────────────────

/**
 * The Skip button appears after this many milliseconds.
 * 0 = immediately; set > TOTAL_MS to never show it.
 */
export const SKIP_SHOW_AT_MS = 800;
