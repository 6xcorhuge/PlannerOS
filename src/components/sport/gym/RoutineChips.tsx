// Choisir une routine (planning, séance passée) : pastilles de la couleur complémentaire, et + pour en créer une.
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { useHaptics } from '@/hooks/useHaptics';
import { selectRoutines, useGym } from '@/sport/gym/store';
import { RoutineSheet, type RoutineDraft } from './RoutineSheet';
import { P, S, SOFT, useRoutineColor } from './kit';

export function RoutineChips({ value, onPick, free, bg = SOFT, z = 55 }: {
  value: string | null; onPick: (id: string | null) => void;
  /** Propose aussi « Séance libre » (sinon, retoucher la routine choisie l'enlève) */
  free?: boolean; bg?: { backgroundColor: string }; z?: number;
}) {
  const routines = selectRoutines(useGym(s => s.items));
  const c = useRoutineColor();
  const { vibrateLight } = useHaptics();
  const [draft, setDraft] = useState<RoutineDraft | null>(null);
  const chip = 'flex min-h-[44px] min-w-0 max-w-full items-center gap-2 rounded-xl px-4 text-[15px] font-semibold';
  const pick = (id: string | null) => { vibrateLight(); onPick(id === value && !free ? null : id); };
  const one = (id: string | null, name: string) => (
    <button key={id ?? 'free'} type="button" aria-pressed={value === id} onClick={() => pick(id)} className={chip} style={value === id ? { backgroundColor: c.bg, color: c.text } : { ...bg, ...P }}>
      {value === id && <Check size={17} strokeWidth={2.6} className="flex-shrink-0" />}<span className="truncate">{name}</span>
    </button>
  );
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Routine">
      {routines.map(r => one(r.id, r.name))}
      {free && one(null, 'Séance libre')}
      <button type="button" aria-label="Créer une routine" onClick={() => { vibrateLight(); setDraft({}); }} className={chip} style={{ ...bg, ...S }}><Plus size={19} />{!routines.length && 'Créer une routine'}</button>
      <RoutineSheet draft={draft} z={z + 10} onClose={() => setDraft(null)} onSaved={r => onPick(r.id)} />
    </div>
  );
}
