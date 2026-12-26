import type { SVGProps } from 'react';

export default function TrophyIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      <path d="M6 9H4a2 2 0 0 1 0-4h2" />
      <path d="M18 9h2a2 2 0 0 0 0-4h-2" />
      <path d="M6 5h12v7a6 6 0 0 1-12 0V5z" />
      <line x1="12" y1="18" x2="12" y2="22" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </svg>
  );
}
