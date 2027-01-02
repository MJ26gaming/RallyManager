import { isOpen } from '../../sim/unfold';
import { StillToCome } from '../Later';
import { useState } from 'react';
import { useGame, useUi } from '../store';
import { Seg } from '../bits';
import { CarTab } from '../garage/Car';
import { Market } from '../garage/Market';
import { RigTab } from '../garage/Rig';
import { TireTab } from '../garage/Tires';
import { Workshop } from '../garage/Workshop';

type Tab = 'car' | 'shop' | 'tires' | 'rig' | 'market';
export function Garage() {
  const g = useGame(),
    want = useUi().tab,
    [tab, setTab] = useState<Tab>(want === 'own' ? 'car' : ((want as Tab | null) ?? (g.cars.length ? 'car' : 'market')));
  return (
    <>
      <div className="head">
        <div>
          <h1>Garage</h1>
          <p>Condition is what you can see. Hatching on a bar shows how unsure you are.</p>
        </div>
        <Seg
          label="Garage section"
          value={tab}
          options={[
            { id: 'car', label: 'Car' },
            { id: 'shop', label: 'Workshop' },
            { id: 'tires', label: `Tires, ${g.tires.filter((t) => t.status === 'ok').length}` },
            { id: 'rig', label: 'Tow rig and spares' },
            { id: 'market', label: `Cars for sale, ${g.market.length + (isOpen(g, 'build') ? (g.finds?.length ?? 0) : 0)}` },
          ]}
          onChange={setTab}
        />
      </div>
      {tab === 'car' ? (
        <CarTab toMarket={() => setTab('market')} start={want === 'own' ? 'own' : undefined} />
      ) : tab === 'shop' ? (
        <Workshop />
      ) : tab === 'tires' ? (
        <TireTab />
      ) : tab === 'rig' ? (
        <RigTab />
      ) : (
        <Market onBuy={() => setTab('car')} />
      )}
      <StillToCome parts={tab === 'market' ? ['build', 'works'] : tab === 'tires' ? ['contingency'] : tab === 'car' ? ['upgrades'] : []} />
    </>
  );
}
