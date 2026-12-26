/** Targeting reticle + numbers + blast — Math Mission */
export default function MathMissionIcon({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      {/* Reticle rings */}
      <circle cx="32" cy="32" r="20" fill="none" stroke="#7bf1a8" strokeWidth="1" opacity="0.4" />
      <circle cx="32" cy="32" r="13" fill="none" stroke="#7bf1a8" strokeWidth="1.5" opacity="0.6" />
      <circle cx="32" cy="32" r="5"  fill="#7bf1a8" opacity="0.9" />
      {/* Crosshairs */}
      <line x1="32" y1="10" x2="32" y2="18" stroke="#7bf1a8" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="32" y1="46" x2="32" y2="54" stroke="#7bf1a8" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="32" x2="18" y2="32" stroke="#7bf1a8" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="46" y1="32" x2="54" y2="32" stroke="#7bf1a8" strokeWidth="1.5" strokeLinecap="round" />
      {/* Numbers floating in corners */}
      <text x="6"  y="16" fontSize="9" fill="#ffe066" fontWeight="bold" opacity="0.9">2</text>
      <text x="50" y="16" fontSize="9" fill="#ff9a3c" fontWeight="bold" opacity="0.9">+</text>
      <text x="8"  y="54" fontSize="9" fill="#b8e0ff" fontWeight="bold" opacity="0.9">5</text>
      <text x="49" y="54" fontSize="9" fill="#a58fff" fontWeight="bold" opacity="0.9">=</text>
      {/* Blast sparks */}
      <circle cx="32" cy="32" r="2.5" fill="white" opacity="0.8" />
      <line x1="32" y1="28" x2="32" y2="25" stroke="#ffe066" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="36" y1="30" x2="38" y2="28" stroke="#ffe066" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="28" y1="30" x2="26" y2="28" stroke="#ffe066" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
