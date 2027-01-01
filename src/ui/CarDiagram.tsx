import { COMP, COMPS, type CompKey } from '../data/cars';
import { model } from '../sim/vehicles';
import type { Car } from '../sim/types';
import { tone } from './bits';

/** Side profiles drawn on a 600 by 220 field, nose to the left, wheels centred at x=142 and x=452. */
const SHAPE: Record<string, { body: string; glass: string[]; paint: string }> = {
  jetta: { paint: '#d9dfe4', body: 'M44 158 L42 122 Q43 114 52 112 L176 102 L228 56 Q232 52 240 52 L372 52 Q380 52 384 57 L424 98 L548 102 Q556 103 557 111 L560 158 Z', glass: ['M192 101 L234 63 L296 62 L296 100 Z', 'M306 62 L370 62 L406 99 L306 100 Z'] },
  focus: { paint: '#2f6da3', body: 'M40 160 Q34 130 52 120 Q104 102 180 100 L244 52 Q258 44 290 43 L420 47 Q470 52 500 84 L530 104 Q552 116 552 140 L550 160 Z', glass: ['M200 99 L252 58 Q266 53 306 53 L306 97 Z', 'M317 53 L412 57 Q440 62 462 92 L317 97 Z'] },
  civic: { paint: '#b93a2a', body: 'M38 160 Q32 134 50 126 Q108 106 190 103 L254 56 Q266 48 296 47 L404 48 Q452 52 498 92 L540 104 Q552 112 552 136 L550 160 Z', glass: ['M208 102 L262 62 Q272 57 310 57 L310 100 Z', 'M321 57 L398 58 Q424 62 456 95 L321 100 Z'] },
  impreza: { paint: '#1f4e9a', body: 'M38 160 Q32 130 50 121 Q106 103 180 100 L240 54 Q252 46 284 46 L372 48 Q394 51 440 92 L536 97 Q556 100 556 120 L558 160 Z M520 97 L528 74 L566 70 L566 78 L538 82 L536 97 Z', glass: ['M198 99 L248 59 Q258 55 300 55 L300 97 Z', 'M310 55 L368 57 Q386 62 418 93 L310 97 Z'] },
  e36: { paint: '#efefea', body: 'M36 158 Q32 128 50 121 Q120 104 202 101 L252 58 Q264 50 300 50 L366 51 Q392 54 436 95 L542 100 Q558 103 558 120 L558 158 Z', glass: ['M218 100 L260 63 Q270 59 306 59 L306 98 Z', 'M316 59 L364 60 Q384 64 414 95 L316 98 Z'] },
  wrx: { paint: '#1b3f86', body: 'M38 160 Q30 128 52 119 Q106 101 180 98 L240 52 Q252 44 284 44 L372 46 Q394 49 440 90 L536 95 Q558 98 558 120 L560 160 Z M98 105 L112 92 L150 90 L158 99 Z M516 95 L524 62 L574 58 L574 68 L538 72 L536 95 Z', glass: ['M198 97 L248 57 Q258 53 300 53 L300 95 Z', 'M310 53 L368 55 Q386 60 418 91 L310 95 Z'] },
  volvo: { paint: '#c9a93b', body: 'M36 158 L36 112 Q37 104 46 103 L182 99 L232 52 Q236 48 246 48 L388 49 Q396 50 400 56 L432 96 L556 99 Q564 100 564 108 L566 158 Z', glass: ['M198 98 L238 59 L300 58 L300 97 Z', 'M310 58 L384 59 L414 96 L310 97 Z'] },
  fiesta: { paint: '#4b9b57', body: 'M44 160 Q36 128 58 117 Q104 101 166 98 L238 48 Q254 39 290 38 L426 43 Q474 50 498 84 L522 98 Q546 112 546 138 L544 160 Z', glass: ['M188 97 L248 54 Q262 48 304 48 L304 94 Z', 'M315 48 L416 53 Q446 60 462 88 L315 94 Z'] },
  e30: { paint: '#a8322a', body: 'M36 158 L34 116 Q36 106 48 105 L200 100 L250 56 Q256 51 268 51 L366 52 Q376 53 384 60 L424 97 L548 101 Q558 102 558 112 L560 158 Z', glass: ['M216 99 L258 62 Q262 60 304 60 L304 98 Z', 'M314 60 L362 61 L404 97 L314 98 Z'] },
  evo: { paint: '#d7dbd9', body: 'M36 160 L32 128 Q34 117 52 114 Q110 101 182 97 L240 50 Q252 42 284 42 L374 44 Q394 47 438 88 L540 93 Q558 96 558 118 L560 160 Z M104 102 L120 90 L152 89 L160 98 Z M512 93 L518 54 L578 50 L578 60 L532 64 L530 93 Z', glass: ['M198 96 L248 55 Q258 51 300 51 L300 94 Z', 'M310 51 L370 53 Q388 58 418 90 L310 94 Z'] },
  sti: { paint: '#2456b8', body: 'M38 160 Q28 126 54 116 Q108 99 182 95 L242 48 Q256 40 290 40 L384 43 Q408 47 448 86 L538 92 Q560 96 560 118 L562 160 Z M100 102 L116 88 L156 86 L164 97 Z M516 92 L524 54 L580 50 L580 61 L538 65 L536 92 Z', glass: ['M200 94 L250 53 Q260 49 302 49 L302 92 Z', 'M312 49 L378 52 Q398 57 428 88 L312 92 Z'] },
  rally4: { paint: '#f0efe8', body: 'M40 160 Q30 126 56 114 Q106 97 168 94 L240 46 Q256 37 292 36 L430 41 Q478 48 502 80 L528 96 Q552 110 552 138 L550 160 Z M470 50 L528 44 L530 54 L486 62 Z', glass: ['M190 93 L250 52 Q264 46 306 46 L306 91 Z', 'M317 46 L420 51 Q450 58 466 86 L317 91 Z'] },
};
const SPOT: Record<CompKey, [number, number]> = { cooling: [74, 134], engine: [150, 112], steering: [142, 166], chassis: [300, 128], drivetrain: [236, 172], suspension: [452, 116], brakes: [452, 166] };
const FILL = { ok: '#256b41', warn: '#f2c200', bad: '#b02a18' } as const;

export function CarDiagram({ car, sel, onPick }: { car: Car; sel?: CompKey; onPick: (k: CompKey) => void }) {
  const s = SHAPE[model(car).id], light = ['#efefea', '#d9dfe4', '#d7dbd9', '#f0efe8', '#c9a93b'].includes(s.paint);
  const wheel = (x: number) => <g key={x}><circle cx={x} cy={162} r={35} fill="#e6eae5" /><circle cx={x} cy={166} r={31} fill="#20262a" /><circle cx={x} cy={166} r={19} fill="#d4d7d2" />{[0, 72, 144, 216, 288].map((a) => <rect key={a} x={x - 2.5} y={149} width={5} height={17} fill="#8b938d" transform={`rotate(${a} ${x} 166)`} />)}</g>;
  return (
    <svg className="carsvg" viewBox="0 0 600 220" role="group" aria-label={`${model(car).name} condition diagram`}>
      <line x1="10" x2="590" y1="198" y2="198" stroke="#a9b5ab" strokeWidth="2" />
      <g transform={car.twist > 14 ? `rotate(${Math.min(2.2, car.twist / 20)} 300 160)` : undefined}>
        <path d={s.body} fill={s.paint} stroke="#17211c" strokeWidth="3" strokeLinejoin="round" />
        {s.glass.map((d) => <path key={d} d={d} fill="#31424a" stroke="#17211c" strokeWidth="2" strokeLinejoin="round" />)}
        <path d="M252 96 L290 58 M352 58 L330 96 M290 58 L352 58" stroke="#c9d3d6" strokeWidth="3" fill="none" />
        <path d="M301 52 V156 M206 104 V150 Q206 156 214 156" stroke="#17211c" strokeWidth="1.5" fill="none" opacity=".55" />
        <rect x="216" y="108" width="72" height="42" rx="3" fill="#fff" stroke="#17211c" /><text x="252" y="137" textAnchor="middle" fontSize="27" fontWeight="600" fontFamily="Barlow Condensed">{((car.year * 7 + car.id.length * 31) % 89) + 10}</text>
        <rect x="300" y="38" width="34" height="9" rx="2" fill={s.paint} stroke="#17211c" strokeWidth="2" />
        <rect x="42" y="124" width="16" height="13" rx="3" fill={light ? '#fff' : '#fff6d5'} stroke="#17211c" strokeWidth="2" /><rect x="545" y="116" width="11" height="17" rx="2" fill="#b02a18" stroke="#17211c" strokeWidth="2" />
        {wheel(142)}{wheel(452)}
        <rect x="177" y="158" width="8" height="32" fill="#b02a18" /><rect x="487" y="158" width="8" height="32" fill="#b02a18" />
        {(car.totalled || car.comps.chassis.known < 45) && <path d="M60 122 l18 14 l-8 10 l20 12 M392 60 l10 16 l-12 8 l16 18" stroke="#b02a18" strokeWidth="3" fill="none" />}
      </g>
      {COMPS.map((k) => { const [x, y] = SPOT[k], v = car.comps[k].known, t = tone(v); return (
        <g key={k} className="hot" role="button" tabIndex={0} aria-pressed={sel === k} aria-label={`${COMP[k].name}, about ${Math.round(v)} of 100`} onClick={() => onPick(k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(k); } }}>
          <title>{COMP[k].name}</title><circle cx={x} cy={y} r={sel === k ? 19 : 16} fill={FILL[t]} stroke={sel === k ? '#17211c' : '#fff'} strokeWidth={sel === k ? 4 : 2.5} /><text x={x} y={y + 5} fill={t === 'warn' ? '#17211c' : '#fff'}>{Math.round(v)}</text>
        </g>); })}
    </svg>
  );
}
