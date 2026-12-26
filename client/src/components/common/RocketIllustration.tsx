/**
 * RocketIllustration — detailed SVG rocket for the landing hero.
 * Body gradient, porthole with reflection, fins, nose cone,
 * animated multi-layer flame, and exhaust particle dots.
 */
export default function RocketIllustration({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="100"
      height="160"
      viewBox="0 0 100 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* Body gradient — silver/white */}
        <linearGradient id="ri-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#c8ccdf" />
          <stop offset="40%" stopColor="#f0f2ff" />
          <stop offset="75%" stopColor="#e0e4f8" />
          <stop offset="100%" stopColor="#9098c0" />
        </linearGradient>

        {/* Nose cone gradient */}
        <linearGradient id="ri-nose" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7b61ff" />
          <stop offset="50%" stopColor="#a994ff" />
          <stop offset="100%" stopColor="#5a44d0" />
        </linearGradient>

        {/* Window outer ring */}
        <radialGradient id="ri-win-outer" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#dde4ff" />
          <stop offset="100%" stopColor="#7b61ff" />
        </radialGradient>

        {/* Window glass */}
        <radialGradient id="ri-win-glass" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#c8d8ff" stopOpacity="1" />
          <stop offset="60%" stopColor="#3344aa" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#1a2060" stopOpacity="1" />
        </radialGradient>

        {/* Flame — core (white-yellow) */}
        <radialGradient id="ri-flame-core" cx="50%" cy="0%" r="100%">
          <stop offset="0%" stopColor="#fffde7" />
          <stop offset="35%" stopColor="#ffd700" />
          <stop offset="100%" stopColor="#ff9800" stopOpacity="0" />
        </radialGradient>

        {/* Flame — outer (orange-red) */}
        <radialGradient id="ri-flame-outer" cx="50%" cy="0%" r="100%">
          <stop offset="0%" stopColor="#ff9800" />
          <stop offset="60%" stopColor="#ff3d00" />
          <stop offset="100%" stopColor="#ff1744" stopOpacity="0" />
        </radialGradient>

        {/* Fin gradient */}
        <linearGradient id="ri-fin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7b61ff" />
          <stop offset="100%" stopColor="#3b2f8a" />
        </linearGradient>

        {/* Accent stripe */}
        <linearGradient id="ri-stripe" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffd700" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ff9800" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      {/* ── Exhaust particles (behind everything) ── */}
      <g className="ri-exhaust">
        <circle cx="44" cy="145" r="2.2" fill="#ff9800" opacity="0.55" className="ri-particle ri-p1" />
        <circle cx="56" cy="148" r="1.8" fill="#ffd700" opacity="0.45" className="ri-particle ri-p2" />
        <circle cx="48" cy="153" r="2.5" fill="#ff6d00" opacity="0.35" className="ri-particle ri-p3" />
        <circle cx="52" cy="158" r="1.5" fill="#ffcc02" opacity="0.28" className="ri-particle ri-p4" />
      </g>

      {/* ── Flame outer ── */}
      <path
        className="ri-flame-outer"
        d="M38 130 Q35 148 50 158 Q65 148 62 130 Q55 138 50 132 Q45 138 38 130Z"
        fill="url(#ri-flame-outer)"
      />

      {/* ── Flame core ── */}
      <path
        className="ri-flame-core"
        d="M42 128 Q40 140 50 148 Q60 140 58 128 Q54 134 50 130 Q46 134 42 128Z"
        fill="url(#ri-flame-core)"
      />

      {/* ── Left fin ── */}
      <path
        d="M32 110 L26 132 L40 120Z"
        fill="url(#ri-fin)"
        opacity="0.95"
      />

      {/* ── Right fin ── */}
      <path
        d="M68 110 L74 132 L60 120Z"
        fill="url(#ri-fin)"
        opacity="0.95"
      />

      {/* ── Rocket body ── */}
      <path
        d="M35 118 Q32 105 32 80 Q32 42 50 18 Q68 42 68 80 Q68 105 65 118Z"
        fill="url(#ri-body)"
      />

      {/* ── Accent stripe ── */}
      <rect x="34" y="104" width="32" height="5" rx="2" fill="url(#ri-stripe)" opacity="0.85" />

      {/* ── Nose cone ── */}
      <path
        d="M35 60 Q33 45 50 18 Q67 45 65 60Z"
        fill="url(#ri-nose)"
        opacity="0.95"
      />

      {/* ── Porthole outer ring ── */}
      <circle cx="50" cy="82" r="11" fill="url(#ri-win-outer)" />

      {/* ── Porthole glass ── */}
      <circle cx="50" cy="82" r="8.5" fill="url(#ri-win-glass)" />

      {/* ── Porthole reflection ── */}
      <ellipse cx="47" cy="78" rx="3" ry="2" fill="white" opacity="0.45" transform="rotate(-20 47 78)" />
      <ellipse cx="53" cy="75" rx="1.2" ry="0.8" fill="white" opacity="0.3" />
    </svg>
  );
}
