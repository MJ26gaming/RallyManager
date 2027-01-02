import { useEffect, useMemo, useRef, useState } from 'react';
import { CITIES, cityOf } from '../data/geo';

const full = (c: { name: string; state: string }) => `${c.name}, ${c.state}`;
/** Type a few letters and pick a city, by mouse, thumb or arrow keys. Leaving without picking puts the old one back. */
export function CityPicker({ home, onPick }: { home: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState(() => full(cityOf(home))),
    [open, setOpen] = useState(false),
    [at, setAt] = useState(0),
    list = useRef<HTMLUListElement>(null);
  useEffect(() => setQ(full(cityOf(home))), [home]);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return CITIES.filter((c) => full(c).toLowerCase().includes(t))
      .sort((a, b) => Number(b.name.toLowerCase().startsWith(t)) - Number(a.name.toLowerCase().startsWith(t)) || b.pop - a.pop)
      .slice(0, 8);
  }, [q]);
  const shown = open && hits.length > 0,
    now = Math.min(at, hits.length - 1);
  useEffect(() => {
    if (shown) list.current?.children[now]?.scrollIntoView({ block: 'nearest' });
  }, [shown, now]);
  const shut = () => {
      setOpen(false);
      setAt(0);
    },
    pick = (c: (typeof hits)[number]) => {
      onPick(c.id);
      setQ(full(c));
      shut();
    };
  return (
    <div className="picker">
      <label className="f">
        City in the US or Canada
        <input
          role="combobox"
          aria-expanded={shown}
          aria-controls="cities"
          aria-autocomplete="list"
          aria-activedescendant={shown ? `city-${hits[now].id}` : undefined}
          autoComplete="off"
          value={q}
          onFocus={(e) => e.target.select()}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setAt(0);
            setOpen(true);
          }}
          onBlur={() => {
            shut();
            setQ(full(cityOf(home)));
          }}
          onKeyDown={(e) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (step) {
              e.preventDefault();
              if (shown) setAt((now + step + hits.length) % hits.length);
              else setOpen(true);
            } else if (e.key === 'Enter') {
              // Never start a career from the middle of choosing a city.
              e.preventDefault();
              if (shown) pick(hits[now]);
            } else if (e.key === 'Escape' && shown) {
              e.preventDefault();
              shut();
              setQ(full(cityOf(home)));
            }
          }}
        />
      </label>
      <ul className="list note" id="cities" role="listbox" aria-label="Cities" ref={list} hidden={!shown}>
        {hits.map((c, i) => (
          <li
            key={c.id}
            id={`city-${c.id}`}
            role="option"
            aria-selected={i === now}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setAt(i)}
            onClick={() => pick(c)}
          >
            {full(c)}
          </li>
        ))}
      </ul>
    </div>
  );
}
