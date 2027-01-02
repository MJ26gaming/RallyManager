import whale from '../assets/whale.webp';
import type { Spot } from '../sim/decals';
import { COMP, COMPS, type CompKey } from '../data/cars';
import { model } from '../sim/vehicles';
import { useId } from 'react';
import { doorNumber, type DecoId } from '../sim/look';
import { rand } from '../sim/rng';
import type { Car, Side } from '../sim/types';
import { nearest, SPOT } from './spots';
import { tone, usePhone } from './bits';

/** Side profiles drawn on a 600 by 220 field, nose to the left, wheels centred at x=142 and x=452. */
const SHAPE: Record<
  string,
  {
    body: string;
    glass: string[];
    paint: string;
    extra?: { d: string; fill: string }[];
    ends?: [number, number];
    cage?: number;
    /** How far down the roof is, for a car you climb down into. */
    low?: number;
    vent?: number;
  }
> = {
  jetta: {
    paint: '#d9dfe4',
    body: 'M44 158 L42 122 Q43 114 52 112 L176 102 L228 56 Q232 52 240 52 L372 52 Q380 52 384 57 L424 98 L548 102 Q556 103 557 111 L560 158 Z',
    glass: ['M192 101 L234 63 L296 62 L296 100 Z', 'M306 62 L370 62 L406 99 L306 100 Z'],
  },
  focus: {
    paint: '#2f6da3',
    body: 'M40 160 Q34 130 52 120 Q104 102 180 100 L244 52 Q258 44 290 43 L420 47 Q470 52 500 84 L530 104 Q552 116 552 140 L550 160 Z',
    glass: ['M200 99 L252 58 Q266 53 306 53 L306 97 Z', 'M317 53 L412 57 Q440 62 462 92 L317 97 Z'],
  },
  civic: {
    paint: '#b93a2a',
    body: 'M38 160 Q32 134 50 126 Q108 106 190 103 L254 56 Q266 48 296 47 L404 48 Q452 52 498 92 L540 104 Q552 112 552 136 L550 160 Z',
    glass: ['M208 102 L262 62 Q272 57 310 57 L310 100 Z', 'M321 57 L398 58 Q424 62 456 95 L321 100 Z'],
  },
  impreza: {
    paint: '#1f4e9a',
    body: 'M38 160 Q32 130 50 121 Q106 103 180 100 L240 54 Q252 46 284 46 L372 48 Q394 51 440 92 L536 97 Q556 100 556 120 L558 160 Z M520 97 L528 74 L566 70 L566 78 L538 82 L536 97 Z',
    glass: ['M198 99 L248 59 Q258 55 300 55 L300 97 Z', 'M310 55 L368 57 Q386 62 418 93 L310 97 Z'],
  },
  e36: {
    paint: '#efefea',
    body: 'M36 158 Q32 128 50 121 Q120 104 202 101 L252 58 Q264 50 300 50 L366 51 Q392 54 436 95 L542 100 Q558 103 558 120 L558 158 Z',
    glass: ['M218 100 L260 63 Q270 59 306 59 L306 98 Z', 'M316 59 L364 60 Q384 64 414 95 L316 98 Z'],
  },
  wrx: {
    paint: '#1b3f86',
    body: 'M38 160 Q30 128 52 119 Q106 101 180 98 L240 52 Q252 44 284 44 L372 46 Q394 49 440 90 L536 95 Q558 98 558 120 L560 160 Z M98 105 L112 92 L150 90 L158 99 Z M516 95 L524 62 L574 58 L574 68 L538 72 L536 95 Z',
    glass: ['M198 97 L248 57 Q258 53 300 53 L300 95 Z', 'M310 53 L368 55 Q386 60 418 91 L310 95 Z'],
  },
  volvo: {
    paint: '#c9a93b',
    body: 'M36 158 L36 112 Q37 104 46 103 L182 99 L232 52 Q236 48 246 48 L388 49 Q396 50 400 56 L432 96 L556 99 Q564 100 564 108 L566 158 Z',
    glass: ['M198 98 L238 59 L300 58 L300 97 Z', 'M310 58 L384 59 L414 96 L310 97 Z'],
  },
  fiesta: {
    paint: '#4b9b57',
    body: 'M44 160 Q36 128 58 117 Q104 101 166 98 L238 48 Q254 39 290 38 L426 43 Q474 50 498 84 L522 98 Q546 112 546 138 L544 160 Z',
    glass: ['M188 97 L248 54 Q262 48 304 48 L304 94 Z', 'M315 48 L416 53 Q446 60 462 88 L315 94 Z'],
  },
  golf3: {
    paint: '#7a2f8a',
    body: 'M44 160 Q34 130 50 119 Q104 104 176 100 L236 50 Q250 42 288 41 L446 43 Q466 45 472 56 L506 100 Q540 106 542 126 L544 160 Z',
    glass: ['M194 99 L246 56 Q258 51 302 51 L302 97 Z', 'M313 51 L434 53 Q448 56 462 92 L313 97 Z'],
  },
  mazda2: {
    paint: '#9fc131',
    ends: [56, 518],
    body: 'M52 160 Q40 124 64 114 Q106 98 162 94 L234 44 Q254 34 296 34 L420 42 Q462 50 480 84 L512 98 Q530 110 530 136 L528 160 Z',
    glass: ['M182 93 L246 49 Q262 42 306 42 L306 90 Z', 'M317 42 L410 50 Q436 57 450 86 L317 90 Z'],
  },
  integra: {
    paint: '#d9dfe4',
    vent: 6,
    body: 'M32 160 Q26 136 46 127 Q112 109 200 104 L260 58 Q274 50 306 50 L398 53 Q440 60 484 95 L540 100 Q558 104 558 124 L556 160 Z',
    glass: ['M216 103 L268 63 Q280 58 318 58 L318 100 Z', 'M328 58 L392 61 Q420 66 456 95 L328 100 Z'],
    extra: [{ d: 'M500 98 L508 82 L556 80 L558 88 L520 92 L516 100 Z', fill: '#d9dfe4' }],
  },
  celica: {
    paint: '#d4622a',
    vent: 11,
    body: 'M30 158 L28 130 Q30 121 46 119 L208 105 L262 60 Q268 55 284 55 L352 56 Q364 57 374 66 L424 98 L542 101 Q556 102 557 114 L560 158 Z',
    glass: ['M224 104 L268 65 Q274 62 318 62 L318 101 Z', 'M328 62 L352 63 L400 97 L328 101 Z'],
    extra: [
      { d: 'M62 117 L66 98 L96 95 L102 113 Z', fill: '#fff6d5' },
      { d: 'M420 97 L440 84 L470 84 L476 99 Z', fill: '#20262a' },
    ],
  },
  e30: {
    paint: '#a8322a',
    body: 'M36 158 L34 116 Q36 106 48 105 L200 100 L250 56 Q256 51 268 51 L366 52 Q376 53 384 60 L424 97 L548 101 Q558 102 558 112 L560 158 Z',
    glass: ['M216 99 L258 62 Q262 60 304 60 L304 98 Z', 'M314 60 L362 61 L404 97 L314 98 Z'],
  },
  evo: {
    paint: '#d7dbd9',
    body: 'M36 160 L32 128 Q34 117 52 114 Q110 101 182 97 L240 50 Q252 42 284 42 L374 44 Q394 47 438 88 L540 93 Q558 96 558 118 L560 160 Z M104 102 L120 90 L152 89 L160 98 Z M512 93 L518 54 L578 50 L578 60 L532 64 L530 93 Z',
    glass: ['M198 96 L248 55 Q258 51 300 51 L300 94 Z', 'M310 51 L370 53 Q388 58 418 90 L310 94 Z'],
  },
  sti: {
    paint: '#2456b8',
    body: 'M38 160 Q28 126 54 116 Q108 99 182 95 L242 48 Q256 40 290 40 L384 43 Q408 47 448 86 L538 92 Q560 96 560 118 L562 160 Z M100 102 L116 88 L156 86 L164 97 Z M516 92 L524 54 L580 50 L580 61 L538 65 L536 92 Z',
    glass: ['M200 94 L250 53 Q260 49 302 49 L302 92 Z', 'M312 49 L378 52 Q398 57 428 88 L312 92 Z'],
  },
  rally4: {
    paint: '#f0efe8',
    body: 'M40 160 Q30 126 56 114 Q106 97 168 94 L240 46 Q256 37 292 36 L430 41 Q478 48 502 80 L528 96 Q552 110 552 138 L550 160 Z M470 50 L528 44 L530 54 L486 62 Z',
    glass: ['M190 93 L250 52 Q264 46 306 46 L306 91 Z', 'M317 46 L420 51 Q450 58 466 86 L317 91 Z'],
  },
  rally3: {
    paint: '#2f6fae',
    body: 'M36 160 Q26 124 54 113 Q104 95 166 92 L236 44 Q254 34 292 33 L432 38 Q482 46 504 78 L530 94 Q556 108 556 138 L554 160 Z',
    glass: ['M188 91 L246 50 Q262 43 306 43 L306 89 Z', 'M317 43 L422 48 Q452 55 468 84 L317 89 Z'],
    extra: [
      { d: 'M474 50 L484 22 L556 18 L558 30 L500 33 L496 72 Z', fill: '#20262a' },
      { d: 'M196 82 L212 70 L220 76 L204 88 Z', fill: '#2f6fae' },
    ],
  },
  rally2: {
    paint: '#d8432f',
    ends: [32, 552],
    body: 'M28 160 Q18 122 50 110 L86 102 Q104 92 164 90 L234 42 Q254 31 294 30 L434 36 Q486 44 508 76 L536 90 Q566 104 566 138 L564 160 Z',
    glass: ['M186 89 L244 48 Q262 41 306 40 L306 87 Z', 'M317 40 L424 46 Q456 53 472 82 L317 87 Z'],
    extra: [
      { d: 'M478 50 L488 10 L576 4 L578 32 L568 32 L566 18 L506 22 L502 74 Z', fill: '#20262a' },
      { d: 'M98 128 Q104 110 142 108 Q182 110 188 130 L178 132 Q172 120 142 118 Q112 120 106 132 Z', fill: '#f4f1e8' },
      { d: 'M408 128 Q414 110 452 108 Q492 110 498 130 L488 132 Q482 120 452 118 Q422 120 416 132 Z', fill: '#f4f1e8' },
    ],
  },
  crownvic: {
    paint: '#e9e9e4',
    ends: [22, 572],
    body: 'M22 158 L20 120 Q22 110 34 109 L190 102 L236 62 Q242 57 254 57 L372 57 Q384 57 392 64 L428 101 L572 106 Q582 107 583 118 L584 158 Z',
    glass: ['M206 101 L244 67 L300 66 L300 100 Z', 'M310 66 L374 66 L412 100 L310 100 Z'],
    extra: [
      { d: 'M186 103 L300 101 L300 158 L186 158 Z', fill: '#20262a' },
      { d: 'M10 112 L20 112 L20 160 L10 160 Z', fill: '#4b545a' },
      { d: 'M196 92 q-4 -12 6 -13 q9 1 7 11 Z', fill: '#d4d7d2' },
    ],
  },
  mustang: {
    paint: '#8e1f24',
    body: 'M30 158 L28 124 Q30 114 44 112 L214 103 L262 62 Q268 56 282 56 L372 57 Q396 60 430 90 L536 97 Q554 99 556 112 L558 158 Z M508 96 L514 84 L566 82 L568 90 L528 92 Z',
    glass: ['M230 102 L270 67 Q276 64 322 64 L322 100 Z', 'M332 64 L372 65 Q392 68 416 92 L332 99 Z'],
    extra: [{ d: 'M84 110 L96 98 L160 95 L176 105 Z', fill: '#20262a' }],
  },
  neon: {
    paint: '#5a3f8f',
    body: 'M40 160 Q28 132 48 120 Q92 102 166 98 L226 54 Q246 40 292 40 L350 42 Q398 48 448 94 L530 102 Q552 106 554 126 L554 160 Z',
    glass: ['M184 97 L236 59 Q252 50 300 50 L300 95 Z', 'M310 50 L348 51 Q384 56 426 93 L310 95 Z'],
  },
  metro: {
    paint: '#33a7a0',
    ends: [84, 499],
    body: 'M78 160 Q66 130 86 120 Q118 106 176 102 L232 52 Q248 40 288 38 L414 42 Q450 46 470 78 L496 102 Q510 112 510 136 L508 160 Z',
    glass: ['M194 101 L242 58 Q256 49 304 48 L304 98 Z', 'M315 48 L404 51 Q434 55 448 84 L315 98 Z'],
  },
  colorado: {
    paint: '#c8741f',
    ends: [37, 555],
    cage: -24,
    body: 'M36 158 L34 116 Q36 106 50 104 L176 98 L218 46 Q224 40 236 40 L322 40 Q334 40 337 50 L344 102 L566 102 L568 158 Z',
    glass: ['M192 97 L228 50 L276 49 L276 96 Z', 'M285 49 L322 49 L328 96 L285 96 Z'],
    extra: [
      { d: 'M372 102 a26 26 0 0 1 52 0 Z', fill: '#20262a' },
      { d: 'M352 102 L352 64 L360 64 L360 102 Z M352 64 L400 102 L390 102 L352 74 Z', fill: '#4b545a' },
    ],
  },
  s240: {
    paint: '#3c6e57',
    body: 'M34 160 Q24 132 44 124 Q112 110 204 104 L258 60 Q270 52 302 52 L360 53 Q398 58 472 94 L542 101 Q558 104 558 122 L558 160 Z',
    glass: ['M220 103 L266 65 Q276 60 316 60 L316 100 Z', 'M326 60 L358 61 Q394 67 444 92 L326 100 Z'],
  },
  v940: {
    paint: '#6d7f8c',
    body: 'M34 158 L34 114 Q35 106 44 105 L180 100 L226 50 Q230 46 240 46 L528 47 Q540 48 543 58 L562 104 L564 158 Z',
    glass: ['M196 99 L234 57 L296 56 L296 98 Z', 'M306 56 L402 56 L402 98 L306 98 Z', 'M412 56 L518 57 L534 98 L412 98 Z'],
  },
  outback: {
    paint: '#2e5f45',
    body: 'M38 160 Q32 130 50 120 Q104 104 180 100 L238 54 Q248 46 282 46 L516 48 Q532 50 540 66 L556 102 L558 160 Z M262 46 L268 36 L500 38 L506 48 Z',
    glass: ['M198 99 L246 60 Q256 55 300 55 L300 97 Z', 'M310 55 L406 56 L406 97 L310 97 Z', 'M416 56 L508 58 L526 96 L416 97 Z'],
    extra: [{ d: 'M40 138 L558 138 L558 158 L40 158 Z', fill: '#b9ad8c' }],
  },
  brz: {
    paint: '#2a7fb8',
    vent: 11,
    body: 'M34 160 Q24 134 48 123 Q110 106 200 102 L262 58 Q276 51 312 51 Q384 52 470 94 L530 98 Q556 102 557 126 L555 160 Z',
    glass: ['M216 101 L270 63 Q282 59 320 59 L320 98 Z', 'M330 59 Q382 62 434 92 L330 98 Z'],
    extra: [{ d: 'M488 97 L500 86 L556 84 L556 92 L510 95 L504 100 Z', fill: '#20262a' }],
  },
  golf2: {
    paint: '#b02a3a',
    ends: [45, 521],
    body: 'M44 160 L42 118 Q43 108 56 107 L176 101 L228 50 Q234 44 248 44 L440 45 Q452 46 458 56 L492 104 L522 106 Q533 108 533 118 L535 160 Z',
    glass: ['M192 100 L236 55 L300 54 L300 98 Z', 'M310 54 L424 55 L450 94 L310 98 Z'],
    extra: [
      { d: 'M462 62 L474 60 L500 102 L488 103 Z', fill: '#20262a' },
      { d: 'M44 146 L534 146 L534 153 L44 153 Z', fill: '#20262a' },
    ],
  },
  is250: {
    paint: '#a89a80',
    body: 'M32 160 Q24 130 46 118 Q108 104 186 100 L242 53 Q256 45 296 45 L378 48 Q406 53 450 91 L540 95 Q564 99 564 122 L563 160 Z',
    glass: ['M202 99 L250 59 Q260 54 302 54 L302 97 Z', 'M312 54 L374 57 Q396 61 430 92 L312 97 Z'],
    extra: [{ d: 'M26 139 L40 134 L44 152 L28 156 Z', fill: '#20262a' }],
  },
  is350: {
    paint: '#54708f',
    body: 'M32 160 Q24 130 46 118 Q108 104 186 100 L242 53 Q256 45 296 45 L378 48 Q406 53 450 91 L540 95 Q564 99 564 122 L563 160 Z',
    glass: ['M202 99 L250 59 Q260 54 302 54 L302 97 Z', 'M312 54 L374 57 Q396 61 430 92 L312 97 Z'],
    extra: [
      { d: 'M26 139 L40 134 L44 152 L28 156 Z', fill: '#20262a' },
      { d: 'M506 94 L514 82 L566 80 L568 88 L526 91 L522 96 Z', fill: '#20262a' },
    ],
  },
  escort: {
    paint: '#f4f1e8',
    vent: 15,
    ends: [33, 540],
    body: 'M34 158 L31 120 Q33 110 46 109 L198 103 L246 62 Q252 56 266 56 L372 56 Q384 57 390 64 L422 98 L540 104 Q552 105 552 116 L554 158 Z',
    glass: ['M214 102 L254 67 L304 66 L304 100 Z', 'M314 66 L372 66 L402 97 L314 100 Z'],
    extra: [
      { d: 'M36 138 L552 132 L552 142 L36 148 Z', fill: '#2456b8' },
      { d: 'M24 104 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 Z', fill: '#fff6d5' },
      { d: 'M44 96 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0 Z', fill: '#fff6d5' },
    ],
  },
  crx: {
    paint: '#e0b400',
    vent: 8,
    ends: [57, 500],
    body: 'M56 160 Q44 134 64 124 Q112 108 190 103 L246 57 Q258 49 292 48 L408 54 Q446 60 476 92 L498 98 Q513 106 513 128 L511 160 Z',
    glass: ['M206 102 L254 62 Q264 57 306 57 L306 99 Z', 'M317 57 L402 62 Q430 67 456 92 L317 99 Z'],
  },
  legacy: {
    paint: '#8b2f45',
    vent: 10,
    body: 'M34 160 L30 130 Q31 119 46 117 L186 102 L238 56 Q246 49 262 49 L386 50 Q398 51 408 62 L442 96 L548 100 Q561 102 561 116 L563 160 Z',
    glass: ['M202 101 L246 61 L302 59 L302 99 Z', 'M312 59 L384 59 L420 95 L312 99 Z'],
    extra: [{ d: 'M92 111 L104 101 L150 97 L158 104 Z', fill: '#20262a' }],
  },
  amx: {
    paint: '#3f8f4e',
    vent: 21,
    cage: 24,
    low: 14,
    ends: [22, 535],
    body: 'M22 158 L18 124 Q20 112 36 111 L238 102 L284 66 Q290 61 304 61 L352 62 Q382 64 474 99 L530 101 Q545 103 546 115 L549 158 Z',
    glass: ['M256 101 L293 71 L326 70 L326 99 Z', 'M336 70 L354 71 Q374 73 424 96 L336 99 Z'],
    extra: [
      { d: 'M90 110 L98 98 L124 97 L130 108 Z M140 108 L148 96 L174 95 L180 106 Z', fill: '#20262a' },
      { d: 'M22 143 L548 143 L548 151 L22 151 Z', fill: '#f4f1e8' },
    ],
  },
};
const FILL = { ok: '#256b41', warn: '#f2c200', bad: '#b02a18' } as const;

const VINYL_D: Record<DecoId, string> = {
  belt: 'M0 126 H600 V140 H0 Z',
  twin: 'M0 120 H600 V126 H0 Z M0 131 H600 V137 H0 Z',
  low: 'M0 138 H600 V220 H0 Z',
  slash: 'M352 20 L412 20 L372 170 L312 170 Z',
  nose: 'M0 0 H122 L104 220 H0 Z',
  tail: 'M600 0 H474 L496 220 H600 Z',
};
const ODD_D: Partial<Record<Side, string>> = {
  nose: 'M0 0 H132 V220 H0 Z',
  left: 'M301 97 H398 V220 H301 Z',
  tail: 'M482 0 H600 V220 H482 Z',
};
/** Spatter thrown back by the wheels, and a tide line along the sill. The dirtier the car, the higher it climbs. */
function Mud({ v }: { v: number }) {
  const r = { rng: 7 },
    top = 158 - v * 0.34,
    dots = Array.from({ length: Math.round(v * 0.9) }, (_, i) => {
      const back = i % 2 ? 478 : 172;
      return <circle key={i} cx={back + rand(r) * 105} cy={top - 12 + rand(r) * (172 - top)} r={1.5 + rand(r) * 4} />;
    });
  return (
    <g fill="#85694a">
      <path opacity=".82" d={`M0 220 V${top + 6} q40 -10 70 2 t74 -4 t66 3 t80 -2 t72 4 t78 -5 t84 3 t76 -2 V220 Z`} />
      {dots}
    </g>
  );
}
export function CarDiagram({
  car,
  sel,
  onPick,
  decals = {},
  crown,
  plain,
}: {
  car: Car;
  sel?: CompKey;
  onPick?: (k: CompKey) => void;
  decals?: Partial<Record<Spot, string>>;
  /** Last year's Super Champio. */
  crown?: boolean;
  /** Just the car, for lists. */
  plain?: boolean;
}) {
  const clip = useId(),
    phone = usePhone();
  const base = SHAPE[model(car).id],
    s = { ...base, paint: car.paint ?? base.paint },
    light = ['#efefea', '#f4f1e8', '#e0b400', '#d9dfe4', '#d7dbd9', '#f0efe8', '#c9a93b', '#e9e9e4', '#d98aa6'].includes(s.paint);
  const wheel = (x: number) => (
    <g key={x}>
      <circle cx={x} cy={162} r={35} className="well" fill="#e6eae5" />
      <circle cx={x} cy={166} r={31} fill="#20262a" />
      <circle cx={x} cy={166} r={19} fill="#d4d7d2" />
      {[0, 72, 144, 216, 288].map((a) => (
        <rect key={a} x={x - 2.5} y={149} width={5} height={17} fill="#8b938d" transform={`rotate(${a} ${x} 166)`} />
      ))}
    </g>
  );
  return (
    <svg
      className={plain ? 'carsvg thumb' : 'carsvg'}
      viewBox={plain ? '10 36 580 166' : '0 0 600 220'}
      onClick={(e) => {
        // A near miss still counts. The markers are smaller than a thumb.
        if (plain) return;
        const m = e.currentTarget.getScreenCTM();
        if (!m) return;
        const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()),
          k = nearest(p.x, p.y);
        if (k) onPick?.(k);
      }}
      {...(plain ? { 'aria-hidden': true } : { role: 'group', 'aria-label': `${model(car).name} condition diagram` })}
    >
      <line x1="10" x2="590" y1="198" y2="198" stroke="#a9b5ab" strokeWidth="2" />
      <g transform={car.twist > 14 ? `rotate(${Math.min(2.2, car.twist / 20)} 300 160)` : undefined}>
        <path d={s.body} fill={s.paint} stroke="#17211c" strokeWidth="3" strokeLinejoin="round" />
        <clipPath id={clip}>
          <path d={s.body} />
        </clipPath>
        <g clipPath={`url(#${clip})`}>
          {(Object.keys(ODD_D) as Side[]).map(
            (k) => car.odd?.[k] && <path key={k} d={ODD_D[k]} fill={car.odd[k]} stroke="#17211c" strokeWidth="2" />,
          )}
          {car.deco && <path d={VINYL_D[car.deco.id]} fill={car.deco.color} />}
          {(car.mud ?? 0) >= 8 && <Mud v={car.mud!} />}
          <path d={s.body} fill="none" stroke="#17211c" strokeWidth="3" strokeLinejoin="round" />
        </g>
        {s.glass.map((d) => (
          <path key={d} d={d} fill="#31424a" stroke="#17211c" strokeWidth="2" strokeLinejoin="round" />
        ))}
        {s.extra?.map((x) => (
          <path key={x.d} d={x.d} fill={x.fill} stroke="#17211c" strokeWidth="2" strokeLinejoin="round" />
        ))}
        {!car.project?.includes('cage') && (
          <path
            d="M252 96 L290 58 M352 58 L330 96 M290 58 L352 58"
            transform={s.cage || s.low ? `translate(${s.cage ?? 0} ${s.low ?? 0})` : undefined}
            stroke="#c9d3d6"
            strokeWidth="3"
            fill="none"
          />
        )}
        <path
          d={`M301 ${52 + (s.low ?? 0)} V156 M206 104 V150 Q206 156 214 156`}
          stroke="#17211c"
          strokeWidth="1.5"
          fill="none"
          opacity=".55"
        />
        {!car.project?.length && (
          <>
            <rect x="216" y="108" width="72" height="42" rx="3" fill="#fff" stroke="#17211c" />
            <text x="252" y="137" textAnchor="middle" fontSize="27" fontWeight="600" fontFamily="Barlow Condensed">
              {doorNumber(car)}
            </text>
          </>
        )}
        {!car.project?.length &&
          (['high', 'mid', 'sill'] as Spot[]).map((k, i) => {
            const t = decals[k];
            return (
              t && (
                <g key={k} aria-hidden="true">
                  <rect x="321" y={109 + i * 18} width="92" height="15" rx="2" fill="#fff" stroke="#17211c" />
                  <text
                    x="367"
                    y={120.5 + i * 18}
                    textAnchor="middle"
                    fontSize={Math.min(12, 190 / t.length)}
                    fontWeight="600"
                    fontFamily="Barlow Condensed"
                  >
                    {t}
                  </text>
                </g>
              )
            );
          })}
        {car.whale && !car.project?.length && (
          <g transform="rotate(-4 505 112)" aria-hidden="true">
            <image href={whale} x="478" y="103" width="56" height="22.7" />
            {crown && <path d="M516 105 l-2 -9 l5 4 l3 -6 l3 6 l5 -4 l-2 9 Z" fill="#f2c200" stroke="#17211c" strokeWidth="1" />}
          </g>
        )}
        <rect x="300" y={38 + (s.vent ?? 0)} width="34" height="9" rx="2" fill={s.paint} stroke="#17211c" strokeWidth="2" />
        <rect
          x={s.ends?.[0] ?? 42}
          y="124"
          width="16"
          height="13"
          rx="3"
          fill={light ? '#fff' : '#fff6d5'}
          stroke="#17211c"
          strokeWidth="2"
        />
        <rect x={s.ends?.[1] ?? 545} y="116" width="11" height="17" rx="2" fill="#b02a18" stroke="#17211c" strokeWidth="2" />
        {wheel(142)}
        {wheel(452)}
        {!car.project?.length && (
          <>
            <rect x="177" y="158" width="8" height="32" fill="#b02a18" />
            <rect x="487" y="158" width="8" height="32" fill="#b02a18" />
          </>
        )}
        {(car.dents?.nose ?? 0) >= 20 && (
          <path
            d={`M${(s.ends?.[0] ?? 42) + 4} 112 l16 9 l-9 10 l18 8 l-10 11`}
            stroke="#17211c"
            strokeWidth={(car.dents!.nose ?? 0) >= 50 ? 5 : 2.5}
            fill="none"
          />
        )}
        {(car.dents?.tail ?? 0) >= 20 && (
          <path
            d={`M${(s.ends?.[1] ?? 545) - 2} 108 l-17 10 l10 10 l-19 9 l11 12`}
            stroke="#17211c"
            strokeWidth={(car.dents!.tail ?? 0) >= 50 ? 5 : 2.5}
            fill="none"
          />
        )}
        {(car.dents?.left ?? 0) >= 20 && (
          <path
            d="M318 118 l22 9 l-13 9 l27 10 M372 112 l-9 15 l17 6 l-12 16"
            stroke="#17211c"
            strokeWidth={(car.dents!.left ?? 0) >= 50 ? 4.5 : 2.5}
            fill="none"
          />
        )}
        {(car.totalled || car.comps.chassis.known < 45) && (
          <path d="M60 122 l18 14 l-8 10 l20 12 M392 60 l10 16 l-12 8 l16 18" stroke="#b02a18" strokeWidth="3" fill="none" />
        )}
      </g>
      {(plain ? [] : COMPS).map((k) => {
        const [x, y] = SPOT[k],
          v = car.comps[k].known,
          t = tone(v);
        return (
          <g
            key={k}
            className="hot"
            role="button"
            tabIndex={0}
            aria-pressed={sel === k}
            aria-label={`${COMP[k].name}, about ${Math.round(v)} of 100`}
            onClick={(e) => {
              e.stopPropagation();
              onPick?.(k);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick?.(k);
              }
            }}
          >
            <title>{COMP[k].name}</title>
            <circle
              cx={x}
              cy={y}
              r={(sel === k ? 19 : 16) + (phone ? 5 : 0)}
              fill={FILL[t]}
              stroke={sel === k ? '#17211c' : '#fff'}
              strokeWidth={sel === k ? 4 : 2.5}
            />
            <text x={x} y={y + (phone ? 7 : 5)} fill={t === 'warn' ? '#17211c' : '#fff'}>
              {Math.round(v)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
