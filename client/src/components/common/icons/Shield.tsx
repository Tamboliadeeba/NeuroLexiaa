import type { SVGProps } from 'react';

export default function ShieldIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      <path d="M12 2l8 3.5v6C20 16.5 16.5 21 12 22 7.5 21 4 16.5 4 11.5v-6L12 2z" />
    </svg>
  );
}
