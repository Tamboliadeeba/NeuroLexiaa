/** Rocket flying through letters — Trip to Space */
export default function TripToSpaceIcon({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      {/* Stars */}
      <circle cx="10" cy="10" r="1.2" fill="#ffe066" opacity="0.8" />
      <circle cx="54" cy="8"  r="0.9" fill="#ffe066" opacity="0.6" />
      <circle cx="58" cy="22" r="1.1" fill="#ffe066" opacity="0.7" />
      <circle cx="8"  cy="42" r="0.8" fill="#ffe066" opacity="0.5" />
      {/* Rocket body */}
      <ellipse cx="32" cy="28" rx="7" ry="14" fill="#7b61ff" />
      <path d="M25 28 L32 10 L39 28 Z" fill="#a58fff" />
      {/* Window */}
      <circle cx="32" cy="26" r="4" fill="#0d1035" stroke="#b8e0ff" strokeWidth="1.5" />
      <circle cx="31" cy="25" r="1.2" fill="#b8e0ff" opacity="0.6" />
      {/* Fins */}
      <path d="M25 34 L20 42 L25 40 Z" fill="#5540cc" />
      <path d="M39 34 L44 42 L39 40 Z" fill="#5540cc" />
      {/* Flame */}
      <ellipse cx="32" cy="45" rx="4" ry="6" fill="#ff9a3c" opacity="0.9" />
      <ellipse cx="32" cy="47" rx="2.5" ry="4" fill="#ffe066" opacity="0.8" />
      {/* Letters floating */}
      <text x="6"  y="20" fontSize="8" fill="#ffe066" fontWeight="bold" opacity="0.9">A</text>
      <text x="50" y="36" fontSize="8" fill="#7bf1a8" fontWeight="bold" opacity="0.9">B</text>
      <text x="12" y="50" fontSize="7" fill="#b8e0ff" fontWeight="bold" opacity="0.8">C</text>
    </svg>
  );
}
