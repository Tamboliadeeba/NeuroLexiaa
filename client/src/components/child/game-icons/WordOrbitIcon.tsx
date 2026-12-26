/** Letters orbiting a planet — Word Orbit */
export default function WordOrbitIcon({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      {/* Planet */}
      <circle cx="32" cy="32" r="11" fill="#1a1060" stroke="#7b61ff" strokeWidth="1.5" />
      <circle cx="28" cy="28" r="3" fill="#7b61ff" opacity="0.3" />
      <circle cx="35" cy="34" r="2" fill="#5540cc" opacity="0.4" />
      {/* Orbit ring */}
      <ellipse cx="32" cy="32" rx="22" ry="8" fill="none" stroke="#ffe066" strokeWidth="1" opacity="0.5" strokeDasharray="3 3" />
      {/* Orbiting letters */}
      <text x="7"  y="35" fontSize="9" fill="#ffe066" fontWeight="bold">W</text>
      <text x="25" y="16" fontSize="9" fill="#7bf1a8" fontWeight="bold">O</text>
      <text x="48" y="35" fontSize="9" fill="#b8e0ff" fontWeight="bold">R</text>
      <text x="27" y="53" fontSize="9" fill="#a58fff" fontWeight="bold">D</text>
      {/* Glint on planet */}
      <circle cx="27" cy="27" r="1.5" fill="white" opacity="0.25" />
      {/* Sparkles */}
      <circle cx="14" cy="14" r="1"   fill="#ffe066" opacity="0.7" />
      <circle cx="52" cy="12" r="0.8" fill="#7bf1a8" opacity="0.6" />
      <circle cx="50" cy="52" r="1"   fill="#b8e0ff" opacity="0.5" />
    </svg>
  );
}
