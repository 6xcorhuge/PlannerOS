// Superset : repère de couleur sur les exercices enchaînés, et feuille pour choisir avec quoi enchaîner.
import { useState } from 'react';
import { Check } from 'lucide-react';
import { supersetPlaces } from '@/sport/gym/superset';
import { ink } from '@/lib/contrast';
import { BottomSheet } from '../BottomSheet';
import { Big, ExoImage, TextButton } from './ui';
import { P, S, SOFT, useExoOf } from './kit';

/** Une couleur par superset de la liste : elles servent seulement à voir qui va avec qui */
const COLORS = ['#BF5AF2', '#30B0C7', '#FF6482', '#5E5CE6', '#34C759'];
const colorOf = (n: number) => COLORS[n % COLORS.length];

export const SupersetBar = ({ n }: { n: number }) => <span className="absolute inset-y-0 left-0 z-10 w-1" style={{ backgroundColor: colorOf(n) }} aria-hidden />;
export const SupersetTag = ({ n }: { n: number }) => (
  <span className="inline-block flex-shrink-0 rounded-lg px-2 py-0.5 text-[13px] font-semibold" style={{ backgroundColor: `color-mix(in srgb, ${colorOf(n)} 22%, transparent)`, color: ink(colorOf(n)) }}>Superset</span>
);

export interface SupersetRow { id: string; ex: string; name?: string; ss?: string }
export function SupersetSheet({ list, at, z, onSave, onClose }: { list: SupersetRow[]; /** Exercice de départ ; -1 : fermée */ at: number; z: number; /** Rangs des exercices choisis, sans celui de départ */ onSave: (others: number[]) => void; onClose: () => void }) {
  return <BottomSheet open={at >= 0} onClose={onClose} z={z} scroll={false}>{at >= 0 && <Choice key={list[at].id} list={list} at={at} onSave={onSave} onClose={onClose} />}</BottomSheet>;
}
function Choice({ list, at, onSave, onClose }: { list: SupersetRow[]; at: number; onSave: (others: number[]) => void; onClose: () => void }) {
  const exoOf = useExoOf(), me = list[at], places = supersetPlaces(list);
  const [chosen, setChosen] = useState(() => list.flatMap((x, i) => (i !== at && me.ss && x.ss === me.ss ? [i] : [])));
  const done = (others: number[]) => { onSave(others); onClose(); };
  return (
    <>
      <div className="flex-shrink-0 px-5 pb-3">
        <h2 className="text-[22px] font-bold" style={P}>Superset</h2>
        <p className="text-[15px] leading-snug" style={S}>Enchaîner « {exoOf(me.ex, me.name ?? '').name} » avec :</p>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden scroll-touch px-4 pb-4">
        {list.map((x, i) => {
          if (i === at) return null;
          const on = chosen.includes(i), exo = exoOf(x.ex, x.name ?? 'Exercice inconnu'), other = places[i] && x.ss !== me.ss ? places[i] : null;
          return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => setChosen(c => (on ? c.filter(k => k !== i) : [...c, i]))} className="flex min-h-[60px] w-full items-center gap-3 rounded-2xl px-3 text-left" style={SOFT}>
              <ExoImage exo={exo} name={x.name} />
              <span className="line-clamp-2 min-w-0 flex-1 text-[15px] font-semibold leading-tight" style={P}>{exo.name}</span>
              {other && !on && <SupersetTag n={other.n} />}
              <span className="flex h-[26px] w-[26px] flex-shrink-0 items-center justify-center rounded-full" style={on ? { backgroundColor: 'var(--accent-color)', color: 'var(--on-accent)' } : { boxShadow: 'inset 0 0 0 2px var(--text-secondary)' }}>{on && <Check size={16} strokeWidth={3} />}</span>
            </button>
          );
        })}
      </div>
      <div className="flex-shrink-0 px-4 pb-safe"><div className="pb-3 pt-2">
        <Big disabled={!chosen.length} onClick={() => done(chosen)}>Enchaîner</Big>
        {me.ss && <TextButton danger onClick={() => done([])}>Retirer du superset</TextButton>}
      </div></div>
    </>
  );
}
