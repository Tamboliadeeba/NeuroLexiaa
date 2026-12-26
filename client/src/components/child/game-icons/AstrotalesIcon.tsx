/** Open book with star/comet pages — Astrotales */
export default function AstrotalesIcon({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      {/* Book spine */}
      <rect x="30" y="18" width="4" height="30" rx="2" fill="#5540cc" />
      {/* Left page */}
      <path d="M30 20 Q18 20 14 24 L14 46 Q18 42 30 42 Z" fill="#1a1060" stroke="#7b61ff" strokeWidth="1" />
      {/* Right page */}
      <path d="M34 20 Q46 20 50 24 L50 46 Q46 42 34 42 Z" fill="#1a1060" stroke="#7b61ff" strokeWidth="1" />
      {/* Lines on left page */}
      <line x1="17" y1="27" x2="27" y2="26" stroke="#7b61ff" strokeWidth="1" opacity="0.5" />
      <line x1="17" y1="31" x2="27" y2="30" stroke="#7b61ff" strokeWidth="1" opacity="0.5" />
      <line x1="17" y1="35" x2="27" y2="34" stroke="#7b61ff" strokeWidth="1" opacity="0.5" />
      {/* Star on right page */}
      <polygon points="42,24 43.2,28 47,28 44.2,30.5 45.2,34.5 42,32 38.8,34.5 39.8,30.5 37,28 40.8,28"
        fill="#ffe066" opacity="0.9" />
      {/* Comet streaks on right page */}
      <line x1="36" y1="38" x2="48" y2="36" stroke="#b8e0ff" strokeWidth="1" opacity="0.6" strokeLinecap="round" />
      <line x1="36" y1="41" x2="46" y2="39" stroke="#b8e0ff" strokeWidth="1" opacity="0.4" strokeLinecap="round" />
      {/* Sparkles above */}
      <circle cx="22" cy="12" r="1.2" fill="#ffe066" opacity="0.8" />
      <circle cx="42" cy="10" r="1"   fill="#7bf1a8" opacity="0.7" />
      <circle cx="32" cy="8"  r="0.8" fill="#a58fff" opacity="0.6" />
    </svg>
  );
}
