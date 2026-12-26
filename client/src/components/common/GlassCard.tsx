import type { ReactNode, HTMLAttributes } from 'react';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  glow?: 'none' | 'accent' | 'gold';
}

export default function GlassCard({ children, className = '', glow = 'accent', style, ...rest }: GlassCardProps) {
  const glowColor =
    glow === 'accent' ? 'rgba(123,97,255,0.18)' :
    glow === 'gold'   ? 'rgba(255,215,0,0.12)' :
    'transparent';

  return (
    <div
      className={`nl-glass-card ${className}`}
      style={{
        background: 'rgba(13, 16, 53, 0.62)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(123, 97, 255, 0.28)',
        borderRadius: '1.25rem',
        boxShadow: `0 0 0 0 transparent, inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 32px rgba(0,0,0,0.45), 0 0 40px ${glowColor}`,
        padding: '2.5rem 2rem',
        position: 'relative',
        overflow: 'hidden',
        ...style,
      }}
      {...rest}
    >
      {/* Inner top highlight */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: '10%',
          right: '10%',
          height: '1px',
          background: 'linear-gradient(to right, transparent, rgba(255,255,255,0.18), transparent)',
          pointerEvents: 'none',
        }}
      />
      {children}
    </div>
  );
}
