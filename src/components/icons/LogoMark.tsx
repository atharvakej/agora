import type { SVGProps } from 'react';

/** The Agora portico: a pediment over four columns on a stepped base. */
export default function LogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="currentColor" {...props}>
      <path d="M16 2.75 29.5 10.5h-27z" />
      <rect x="4" y="11.75" width="24" height="2" rx="0.5" />
      <rect x="6" y="15" width="3" height="9.5" rx="0.5" />
      <rect x="11.67" y="15" width="3" height="9.5" rx="0.5" />
      <rect x="17.33" y="15" width="3" height="9.5" rx="0.5" />
      <rect x="23" y="15" width="3" height="9.5" rx="0.5" />
      <rect x="4" y="25.5" width="24" height="1.75" rx="0.5" />
      <rect x="2.5" y="27.75" width="27" height="1.75" rx="0.5" />
    </svg>
  );
}
