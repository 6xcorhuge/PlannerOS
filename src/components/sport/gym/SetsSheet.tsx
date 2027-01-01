// Séries et récup d'un exercice d'une routine (petite feuille).
import { Link2, Minus, Plus, Trash2 } from 'lucide-react';
import { BottomSheet } from '../BottomSheet';
import { plural } from '@/sport/gym/calc';
import { withRest } from '@/sport/gym/superset';
import { MAX_REST, MAX_SETS, type RoutineItem } from '@/sport/gym/types';
import { Big, ExoImage, Round, TextButton } from './ui';
import { LIFT, P, restLabel, restStep, S, SOFT, useExoOf } from './kit';

export function Stepper({ label, value, onMinus, onPlus, min, max }: { label: string; value: string; onMinus: () => void; onPlus: () => void; min: boolean; max: boolean }) {
  const btn = 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full disabled:opacity-35';
  return (
    <div className="flex min-h-[88px] items-center rounded-3xl px-4" style={SOFT} role="group" aria-label={label}>
      <span className="min-w-0 flex-1 text-[17px] font-semibold" style={P}>{label}</span>
      <button type="button" aria-label={`Moins : ${label}`} disabled={min} onClick={onMinus} className={btn} style={{ ...LIFT, ...P }}><Minus size={20} /></button>
      <span aria-live="polite" className="w-[112px] text-center text-[21px] font-bold tabular-nums" style={P}>{value}</span>
      <button type="button" aria-label={`Plus : ${label}`} disabled={max} onClick={onPlus} className={btn} style={{ ...LIFT, ...P }}><Plus size={20} /></button>
    </div>
  );
}
export function SetsSheet<T extends RoutineItem>({ items, index, onChange, onIndex, onRemove, onLink, onClose, z = 55 }: {
  items: T[]; index: number | null;
  onChange: (items: T[]) => void; /** Choisir avec quoi enchaîner cet exercice */ onLink: (i: number) => void; onIndex: (i: number) => void; onRemove: (i: number) => void; onClose: () => void; z?: number;
}) {
  const exoOf = useExoOf();
  const i = index ?? -1, cur = items[i];
  const set = (patch: Partial<RoutineItem>) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const uniform = items.every(x => x.sets === cur?.sets && x.rest === cur?.rest);
  const linked = !!cur?.ss && items.some((x, k) => k !== i && x.ss === cur.ss);
  const exo = cur && exoOf(cur.ex, 'Exercice inconnu');
  return (
    <BottomSheet open={!!cur} onClose={onClose} size="compact" z={z}>
      {cur && (
        <div className="space-y-3 px-4 pb-4">
          <div className="flex items-center gap-3">
            <ExoImage exo={exo} size={54} />
            <div className="min-w-0 flex-1">
              <h2 className="line-clamp-2 text-[20px] font-bold leading-tight" style={P}>{exo.name}</h2>
              <p className="text-[14px]" style={S}>Exercice {i + 1} sur {items.length}</p>
            </div>
            <Round label="Retirer l’exercice" Icon={Trash2} color="var(--danger-ink)" onClick={() => onRemove(i)} />
          </div>
          <Stepper label="Séries" value={String(cur.sets)} min={cur.sets <= 1} max={cur.sets >= MAX_SETS} onMinus={() => set({ sets: cur.sets - 1 })} onPlus={() => set({ sets: cur.sets + 1 })} />
          <Stepper label={linked ? 'Récup en fin de tour' : 'Récup'} value={restLabel(cur.rest)} min={cur.rest <= 0} max={cur.rest >= MAX_REST} onMinus={() => onChange(withRest(items, i, restStep(cur.rest, -1)))} onPlus={() => onChange(withRest(items, i, restStep(cur.rest, 1)))} />
          {items.length > 1 && (
            <button type="button" onClick={() => onLink(i)} className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold" style={{ ...SOFT, ...P }}>
              <Link2 size={18} /> {linked ? 'Modifier le superset' : 'Enchaîner en superset'}
            </button>
          )}
          {items.length > 1 && (
            <button type="button" disabled={uniform} onClick={() => onChange(items.map(x => ({ ...x, sets: cur.sets, rest: cur.rest })))}
              className="min-h-[44px] w-full text-[16px] font-semibold" style={{ color: uniform ? 'var(--text-secondary)' : 'var(--accent-ink)' }}>
              {uniform ? `Pareil pour ${plural(items.length, 'exercice')}` : 'Appliquer à tous les exercices'}
            </button>
          )}
          {i < items.length - 1 ? <Big onClick={() => onIndex(i + 1)}>Exercice suivant</Big> : <Big onClick={onClose}>Terminé</Big>}
          {i < items.length - 1 && <TextButton onClick={onClose}>Terminé</TextButton>}
        </div>
      )}
    </BottomSheet>
  );
}
