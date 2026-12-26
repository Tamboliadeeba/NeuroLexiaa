import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';

type BaseProps = {
  children: ReactNode;
  variant?: 'accent' | 'highlight' | 'ghost';
  size?: 'md' | 'lg';
  className?: string;
};

type ButtonProps = BaseProps & ButtonHTMLAttributes<HTMLButtonElement> & { as?: 'button' };
type AnchorProps = BaseProps & AnchorHTMLAttributes<HTMLAnchorElement> & { as: 'a' };

type GlowButtonProps = ButtonProps | AnchorProps;

const VARIANTS = {
  accent: {
    bg: 'var(--color-accent)',
    fg: '#ffffff',
    glow: 'rgba(123, 97, 255, 0.55)',
    glowHover: 'rgba(123, 97, 255, 0.85)',
    border: 'rgba(169, 148, 255, 0.4)',
    gradient: 'linear-gradient(135deg, #9177ff 0%, #7b61ff 50%, #5a44d0 100%)',
  },
  highlight: {
    bg: 'var(--color-highlight)',
    fg: '#0d0e1a',
    glow: 'rgba(255, 215, 0, 0.45)',
    glowHover: 'rgba(255, 215, 0, 0.75)',
    border: 'rgba(255, 215, 0, 0.5)',
    gradient: 'linear-gradient(135deg, #ffe55c 0%, #ffd700 50%, #e6b800 100%)',
  },
  ghost: {
    bg: 'rgba(13,16,53,0.7)',
    fg: 'var(--color-text)',
    glow: 'rgba(123, 97, 255, 0.2)',
    glowHover: 'rgba(123, 97, 255, 0.4)',
    border: 'rgba(123, 97, 255, 0.35)',
    gradient: 'rgba(13,16,53,0.7)',
  },
} as const;

const SIZES = {
  md: { padding: '0.75rem 1.5rem', fontSize: '1rem', minHeight: '48px' },
  lg: { padding: '1rem 2rem', fontSize: '1.15rem', minHeight: '56px' },
} as const;

export default function GlowButton(props: GlowButtonProps) {
  const { children, variant = 'accent', size = 'lg', className = '', as: Tag = 'button', ...rest } = props;
  const v = VARIANTS[variant];
  const s = SIZES[size];

  const baseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    padding: s.padding,
    minHeight: s.minHeight,
    minWidth: '48px',
    background: v.gradient,
    color: v.fg,
    border: `1px solid ${v.border}`,
    borderRadius: '0.875rem',
    fontWeight: 700,
    fontSize: s.fontSize,
    letterSpacing: '0.04em',
    lineHeight: 1.4,
    cursor: 'pointer',
    textDecoration: 'none',
    boxShadow: `0 0 16px ${v.glow}, inset 0 1px 0 rgba(255,255,255,0.15)`,
    transition: 'box-shadow 0.3s ease, transform 0.2s ease',
    position: 'relative',
    overflow: 'hidden',
    userSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
  };

  function handleMouseEnter(e: React.MouseEvent<HTMLElement>) {
    const el = e.currentTarget as HTMLElement;
    el.style.boxShadow = `0 0 28px ${v.glowHover}, inset 0 1px 0 rgba(255,255,255,0.2)`;
    el.style.transform = 'translateY(-2px) scale(1.01)';
  }
  function handleMouseLeave(e: React.MouseEvent<HTMLElement>) {
    const el = e.currentTarget as HTMLElement;
    el.style.boxShadow = `0 0 16px ${v.glow}, inset 0 1px 0 rgba(255,255,255,0.15)`;
    el.style.transform = 'translateY(0) scale(1)';
  }
  function handleMouseDown(e: React.MouseEvent<HTMLElement>) {
    (e.currentTarget as HTMLElement).style.transform = 'translateY(1px) scale(0.98)';
  }
  function handleMouseUp(e: React.MouseEvent<HTMLElement>) {
    (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px) scale(1.01)';
  }

  if (Tag === 'a') {
    const { as: _as, variant: _v, size: _s, ...aRest } = rest as AnchorProps;
    return (
      <a
        style={baseStyle}
        className={`nl-glow-btn ${className}`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        {...aRest}
      >
        <span className="nl-btn-shimmer" aria-hidden="true" />
        {children}
      </a>
    );
  }

  const { as: _as, variant: _v, size: _s, ...btnRest } = rest as ButtonProps;
  return (
    <button
      type="button"
      style={baseStyle}
      className={`nl-glow-btn ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      {...btnRest}
    >
      <span className="nl-btn-shimmer" aria-hidden="true" />
      {children}
    </button>
  );
}
