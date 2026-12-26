import type { SVGProps } from 'react';

export default function RocketIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d="M4.5 16.5L2 22l5.5-2.5" />
      <path d="M12 2C8 6 7 10 7 14l3 3c4 0 8-1 12-5C20 6 16 2 12 2z" />
      <circle cx="13.5" cy="10.5" r="1.5" />
      <path d="M7 14c-2 1-3.5 3-3 5" />
    </svg>
  );
}
