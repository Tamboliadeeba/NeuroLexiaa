import type { SVGProps } from 'react';

/** Child icon — smaller figure with a star above */
export default function ChildIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      <circle cx="12" cy="8" r="2.8" />
      <path d="M5 21c0-3.3 3.1-6 7-6s7 2.7 7 6" />
      <path d="M12 1.5l.5 1.5h1.6l-1.3 1 .5 1.5-1.3-1-1.3 1 .5-1.5L9.9 3h1.6z" fill="currentColor" strokeWidth="0" />
    </svg>
  );
}
