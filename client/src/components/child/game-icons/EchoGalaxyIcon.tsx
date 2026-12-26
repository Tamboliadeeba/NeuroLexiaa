/** Sound waves + galaxy spiral — Echo Galaxy */
export default function EchoGalaxyIcon({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      {/* Galaxy spiral */}
      <circle cx="32" cy="32" r="18" fill="none" stroke="#7b61ff" strokeWidth="0.5" opacity="0.3" />
      <circle cx="32" cy="32" r="12" fill="none" stroke="#7b61ff" strokeWidth="0.5" opacity="0.4" />
      <circle cx="32" cy="32" r="6"  fill="#1a1060" stroke="#7b61ff" strokeWidth="1" opacity="0.9" />
      <circle cx="32" cy="32" r="3"  fill="#7b61ff" opacity="0.9" />
      {/* Sound wave arcs — left */}
      <path d="M20 26 Q16 32 20 38" stroke="#ffe066" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M16 22 Q10 32 16 42" stroke="#ffe066" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.6" />
      <path d="M12 18 Q4  32 12 46" stroke="#ffe066" strokeWidth="1"   fill="none" strokeLinecap="round" opacity="0.35" />
      {/* Sound wave arcs — right */}
      <path d="M44 26 Q48 32 44 38" stroke="#7bf1a8" strokeWidth="2"   fill="none" strokeLinecap="round" />
      <path d="M48 22 Q54 32 48 42" stroke="#7bf1a8" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.6" />
      <path d="M52 18 Q60 32 52 46" stroke="#7bf1a8" strokeWidth="1"   fill="none" strokeLinecap="round" opacity="0.35" />
      {/* Dots on spiral arms */}
      <circle cx="32" cy="14" r="1.5" fill="#ffe066" opacity="0.7" />
      <circle cx="46" cy="32" r="1.5" fill="#b8e0ff" opacity="0.7" />
      <circle cx="32" cy="50" r="1.5" fill="#7bf1a8" opacity="0.7" />
      <circle cx="18" cy="32" r="1.5" fill="#a58fff" opacity="0.7" />
    </svg>
  );
}
