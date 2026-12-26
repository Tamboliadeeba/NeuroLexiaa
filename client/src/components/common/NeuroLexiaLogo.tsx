/**
 * NeuroLexiaLogo — atom-style orbit around a star, gold + purple.
 * Shown next to the app title on the landing page.
 */
export default function NeuroLexiaLogo({
  size = 56,
  label = 'NeuroLexia logo mark',
}: {
  size?: number;
  label?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={label}
      role="img"
    >
      <defs>
        <radialGradient id="nlg-star" cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor="#fff6b0" />
          <stop offset="100%" stopColor="#ffd700" />
        </radialGradient>
        <radialGradient id="nlg-orb1" cx="40%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#a994ff" />
          <stop offset="100%" stopColor="#7b61ff" />
        </radialGradient>
        <filter id="nlg-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Outer orbit ring — tilted ellipse */}
      <ellipse
        cx="28" cy="28" rx="25" ry="10"
        stroke="#7b61ff" strokeWidth="1.8" fill="none"
        strokeDasharray="4 2"
        transform="rotate(-30 28 28)"
        opacity="0.7"
      />

      {/* Second orbit ring */}
      <ellipse
        cx="28" cy="28" rx="25" ry="10"
        stroke="#ffd700" strokeWidth="1.4" fill="none"
        strokeDasharray="4 2"
        transform="rotate(60 28 28)"
        opacity="0.55"
      />

      {/* Third orbit ring */}
      <ellipse
        cx="28" cy="28" rx="25" ry="10"
        stroke="#7b61ff" strokeWidth="1.2" fill="none"
        strokeDasharray="3 3"
        transform="rotate(160 28 28)"
        opacity="0.4"
      />

      {/* Orbiting dots */}
      <circle cx="53" cy="28" r="3" fill="url(#nlg-orb1)" filter="url(#nlg-glow)"
        transform="rotate(-30 28 28)" />
      <circle cx="3" cy="28" r="2.2" fill="#ffd700" opacity="0.9"
        transform="rotate(60 28 28)" />
      <circle cx="53" cy="28" r="2" fill="#ffd700" opacity="0.7"
        transform="rotate(160 28 28)" />

      {/* Centre star */}
      <circle cx="28" cy="28" r="7" fill="url(#nlg-star)" filter="url(#nlg-glow)" />
      {/* Star rays */}
      {[0, 45, 90, 135].map((deg) => (
        <line
          key={deg}
          x1="28" y1="19" x2="28" y2="37"
          stroke="#fff6b0"
          strokeWidth="1"
          opacity="0.5"
          transform={`rotate(${deg} 28 28)`}
        />
      ))}
    </svg>
  );
}
