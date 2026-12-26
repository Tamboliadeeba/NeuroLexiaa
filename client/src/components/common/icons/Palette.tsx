import type { SVGProps } from 'react';

export default function PaletteIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
      <circle cx="13.5" cy="6.5" r="0.5" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="10.5" r="0.5" fill="currentColor" stroke="none" />
      <circle cx="8.5"  cy="7.5"  r="0.5" fill="currentColor" stroke="none" />
      <circle cx="6.5"  cy="12"   r="0.5" fill="currentColor" stroke="none" />
      <path d="M12 2C6.5 2 2 6.5 2 12a10 10 0 0 0 10 10c.926 0 1.648-.746 1.648-1.667 0-.46-.17-.876-.454-1.194a1.615 1.615 0 0 1-.421-1.072c0-.921.749-1.667 1.671-1.667H16c2.757 0 5-2.244 5-5C21 6.756 16.971 2 12 2z" />
    </svg>
  );
}
