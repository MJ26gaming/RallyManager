import { useId, type ReactNode } from 'react';
import type { DrinkId } from '../data/drinks';

const INK = '#17211c';
/** None of them are quite straight, and no two are the same size. Same ink and the same care as the cars. */
const ART: Record<DrinkId, { body: string; top: [number, number, number]; paint: string; art: ReactNode }> = {
  goose: {
    body: 'M24 24 L72 21 L82 33 L80 126 L70 135 L26 136 L17 127 L15 35 Z',
    top: [48, 22, 24],
    paint: '#9fc131',
    art: (
      <>
        <path
          d="M34 140 Q30 104 42 84 Q30 62 50 54 Q70 52 68 70 Q66 84 58 88 Q66 110 74 140 Z"
          fill="#f4f1e8"
          stroke={INK}
          strokeWidth="2.5"
        />
        <path d="M65 62 L90 58 L70 70 L88 80 L62 78 Z" fill="#d4622a" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <circle cx="54" cy="65" r="5" fill="#fff" stroke={INK} strokeWidth="1.5" />
        <circle cx="56" cy="66" r="2" fill={INK} />
        <path d="M46 57 L60 62" stroke={INK} strokeWidth="3" />
      </>
    ),
  },
  engine: {
    body: 'M28 18 L70 20 L77 30 L79 128 L71 136 L27 134 L20 126 L19 29 Z',
    top: [49, 19, 21],
    paint: '#20262a',
    art: (
      <>
        <path
          d="M30 72 H38 V62 H46 V56 H40 V50 H60 V56 H54 V62 H62 L68 70 H72 V64 H79 V96 H72 V88 H68 L62 98 H44 L38 90 H30 V98 H24 V64 H30 Z"
          fill="none"
          stroke="#f2a200"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M52 66 L45 81 H53 L49 93 L60 76 H52 L56 66 Z" fill="#f2a200" />
        <path d="M22 113 L78 115" stroke="#d4622a" strokeWidth="6" />
      </>
    ),
  },
  toad: {
    body: 'M20 30 L77 28 L88 40 L86 124 L76 134 L21 135 L11 125 L10 41 Z',
    top: [49, 29, 29],
    paint: '#3c6e57',
    art: (
      <>
        <path d="M8 128 Q6 84 30 80 Q49 70 70 80 Q92 86 89 128 Z" fill="#9fc131" stroke={INK} strokeWidth="2.5" />
        <circle cx="31" cy="74" r="13" fill="#9fc131" stroke={INK} strokeWidth="2.5" />
        <circle cx="68" cy="71" r="10" fill="#9fc131" stroke={INK} strokeWidth="2.5" />
        <circle cx="30" cy="73" r="8" fill="#fff6d5" stroke={INK} strokeWidth="1.5" />
        <circle cx="69" cy="70" r="5.5" fill="#fff6d5" stroke={INK} strokeWidth="1.5" />
        <path d="M24 74 H33 M67 69 H73" stroke={INK} strokeWidth="3.5" />
        <path d="M18 103 Q49 116 81 99" stroke={INK} strokeWidth="2.5" fill="none" />
        <g fill="#6d9a2c">
          <circle cx="25" cy="118" r="4" />
          <circle cx="45" cy="92" r="3" />
          <circle cx="62" cy="120" r="5" />
          <circle cx="77" cy="113" r="2.5" />
        </g>
      </>
    ),
  },
  hornet: {
    body: 'M29 14 L68 16 L75 25 L74 129 L66 137 L31 136 L23 128 L22 24 Z',
    top: [48, 15, 19],
    paint: '#fff6d5',
    art: (
      <>
        <path d="M44 62 Q20 34 27 58 Q29 68 46 70 Z M54 62 Q80 30 72 56 Q69 68 52 70 Z" fill="#c9d3d6" stroke={INK} strokeWidth="2" />
        <path
          d="M48 122 L42 108 Q24 92 32 74 Q48 58 65 74 Q73 92 55 108 Z"
          fill="#f2c200"
          stroke={INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M31 84 Q48 92 67 83 M33 97 Q48 105 64 96" stroke={INK} strokeWidth="6" fill="none" />
        <circle cx="42" cy="73" r="4.5" fill="#fff" stroke={INK} strokeWidth="1.5" />
        <circle cx="56" cy="72" r="6" fill="#fff" stroke={INK} strokeWidth="1.5" />
        <circle cx="43" cy="74" r="1.7" fill={INK} />
        <circle cx="53" cy="71" r="1.7" fill={INK} />
      </>
    ),
  },
  uncle: {
    body: 'M25 22 L74 19 L83 31 L77 127 L68 135 L30 137 L21 129 L15 34 Z',
    top: [49, 21, 24],
    paint: '#2456b8',
    art: (
      <>
        <path d="M27 72 Q24 116 49 120 Q74 116 72 70 Z" fill="#e5b48c" stroke={INK} strokeWidth="2.5" />
        <path d="M24 74 Q26 46 50 46 Q72 46 74 68 L92 75 L72 77 Z" fill="#b02a18" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M54 50 L45 62 H53 L48 72 L61 58 H53 Z" fill="#f2c200" />
        <circle cx="40" cy="85" r="4" fill="#fff" stroke={INK} strokeWidth="1.5" />
        <circle cx="59" cy="83" r="5" fill="#fff" stroke={INK} strokeWidth="1.5" />
        <circle cx="41" cy="86" r="1.6" fill={INK} />
        <circle cx="57" cy="83" r="1.6" fill={INK} />
        <path d="M30 103 Q36 91 49 97 Q62 90 70 101 Q60 108 49 102 Q38 110 30 103 Z" fill="#4a3524" stroke={INK} strokeWidth="2" />
      </>
    ),
  },
  gravel: {
    body: 'M22 27 L75 25 L84 36 L87 125 L78 134 L20 136 L11 127 L13 38 Z',
    top: [48, 26, 27],
    paint: '#7a2f8a',
    art: (
      <>
        <path d="M8 86 q8 -12 16 0 t16 0 t16 0 t16 0 t18 0 V140 H8 Z" fill="#85694a" stroke={INK} strokeWidth="2.5" />
        <path d="M8 104 q8 -9 16 0 t16 0 t16 0 t16 0 t18 0" stroke={INK} strokeWidth="2" fill="none" />
        <path
          d="M22 118 l10 -5 l8 6 l-5 8 h-10 Z M52 124 l6 -9 l12 2 l3 9 l-9 5 Z"
          fill="#b9ad8c"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <g fill="#c79bd3" stroke={INK} strokeWidth="2">
          <circle cx="42" cy="56" r="8" />
          <circle cx="56" cy="54" r="9" />
          <circle cx="49" cy="68" r="8" />
        </g>
        <path d="M50 46 q-2 -9 8 -10" stroke={INK} strokeWidth="3" fill="none" />
      </>
    ),
  },
  shift: {
    body: 'M27 19 L72 22 L80 33 L82 127 L73 136 L24 134 L16 125 L18 29 Z',
    top: [50, 21, 22],
    paint: '#1b3f86',
    art: (
      <>
        <path
          d="M62 48 Q22 50 27 86 Q34 120 70 112 Q46 102 47 80 Q48 60 62 48 Z"
          fill="#f0c9a0"
          stroke={INK}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="38" cy="76" r="5" fill="#fff" stroke={INK} strokeWidth="1.5" />
        <path d="M32 75 H44" stroke={INK} strokeWidth="3" />
        <path d="M33 84 q5 5 10 0 M34 88 q4 4 8 0" stroke="#7d5f8a" strokeWidth="2" fill="none" />
        <path d="M37 99 q6 -4 11 1" stroke={INK} strokeWidth="2.5" fill="none" />
        <path d="M64 62 h8 l-8 9 h9 M58 82 h11 l-11 12 h13" stroke="#fff6d5" strokeWidth="3" fill="none" strokeLinejoin="round" />
      </>
    ),
  },
  possum: {
    body: 'M23 25 L73 27 L85 38 L82 128 L72 135 L25 134 L14 124 L16 36 Z',
    top: [48, 26, 25],
    paint: '#d98aa6',
    art: (
      <>
        <circle cx="26" cy="62" r="10" fill="#4b545a" stroke={INK} strokeWidth="2.5" />
        <circle cx="68" cy="58" r="12" fill="#4b545a" stroke={INK} strokeWidth="2.5" />
        <path
          d="M20 76 Q24 56 48 57 Q74 56 77 76 Q74 92 56 106 Q48 118 41 106 Q22 92 20 76 Z"
          fill="#d4d7d2"
          stroke={INK}
          strokeWidth="2.5"
        />
        <circle cx="36" cy="77" r="6" fill={INK} />
        <circle cx="61" cy="76" r="7.5" fill={INK} />
        <circle cx="38" cy="75" r="2" fill="#fff" />
        <circle cx="64" cy="73" r="2.5" fill="#fff" />
        <path
          d="M34 98 L62 96 L58 103 L54 98 L50 105 L46 99 L42 105 L39 99 Z"
          fill="#fff"
          stroke={INK}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="48" cy="112" r="5" fill="#d98aa6" stroke={INK} strokeWidth="2" />
      </>
    ),
  },
};
/** Empty ones have been stood on. */
export function Can({ id, empty, size = 76 }: { id: DrinkId; empty?: boolean; size?: number }) {
  const clip = useId(),
    { body, top, paint, art } = ART[id],
    [x, y, w] = top;
  return (
    <svg className="can" viewBox="0 0 98 146" width={(size * 98) / 146} height={size} aria-hidden="true">
      <clipPath id={clip}>
        <path d={body} />
      </clipPath>
      <g transform={empty ? 'translate(-14 62) skewX(9) scale(1 .56)' : undefined}>
        <path d={body} fill={paint} />
        <g clipPath={`url(#${clip})`}>
          {art}
          <path d={`M${x - w + 2} ${y + 8} V134`} stroke="#fff" strokeWidth="5" opacity=".28" />
        </g>
        <path d={body} fill="none" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <ellipse cx={x} cy={y} rx={w} ry="6" fill="#c9d3d6" stroke={INK} strokeWidth="3" />
        <path d={`M${x - 5} ${y - 1} q5 -5 11 0 q-5 4 -11 0 Z`} fill={empty ? INK : '#8b938d'} stroke={INK} strokeWidth="1.5" />
        {empty && <path d="M17 66 L40 74 L30 88 L58 80 L82 92" stroke={INK} strokeWidth="3" fill="none" opacity=".7" />}
      </g>
    </svg>
  );
}
