import type { Surf } from '../sim/types';

/** A small picture of the sky, always next to the word for it. */
export function Wx({ s }: { s: Surf }) {
  const line = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  const cloud = <path {...line} d="M5.5 12.5 a3.5 3.5 0 0 1 .4 -7 a4.6 4.6 0 0 1 8.8 1 a3 3 0 0 1 -.2 6 Z" />;
  return (
    <svg className="wx" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      {s === 'dry' ? (
        <>
          <circle {...line} cx="10" cy="10" r="3.8" />
          <path
            {...line}
            d="M10 1.8v2 M10 16.2v2 M1.8 10h2 M16.2 10h2 M4.2 4.2l1.4 1.4 M14.4 14.4l1.4 1.4 M4.2 15.8l1.4 -1.4 M14.4 5.6l1.4 -1.4"
          />
        </>
      ) : s === 'wet' ? (
        <>
          {cloud}
          <path {...line} d="M7 15l-1 3 M11 15l-1 3 M15 15l-1 3" />
        </>
      ) : s === 'ice' ? (
        <path {...line} d="M3 6h14 M5 6l1.5 9 l1.5 -9 M9 6l1.5 12 l1.5 -12 M13 6l1.2 7 l1.3 -7" />
      ) : (
        <path {...line} d="M10 2v16 M3 6l14 8 M17 6l-14 8 M8 3.5l2 2 l2 -2 M8 16.5l2 -2 l2 2" />
      )}
    </svg>
  );
}
