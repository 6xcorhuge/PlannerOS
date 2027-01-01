// Carnet d'entraînement : Statistiques, Routines, Exercices, Mesures.
import { useState } from 'react';
import { ClipboardList, Star } from 'lucide-react';
import { useHaptics } from '@/hooks/useHaptics';
import { useLongPress } from '@/hooks/useLongPress';
import { primeKeyboard } from '@/lib/keyboard';
import { SwipeToDeleteRow } from '@/components/inbox/SwipeToDeleteRow';
import { selectFavorites, selectRoutines, toggleFavorite, useGym } from '@/sport/gym/store';
import { useSportUI, type BookTab } from '@/sport/gym/ui';
import { plural } from '@/sport/gym/calc';
import type { Routine } from '@/sport/gym/types';
import { ActionBar } from './ActionBar';
import { ExoStrip } from './ExoStrip';
import { ExoForm, type ExoDraft } from './ExoForm';
import { ExoList, ExoRow } from './ExoList';
import { NoExo } from './ExoPicker';
import { MeasuresTab } from './MeasuresTab';
import { removeRoutine, routineActions } from './routineActions';
import { RoutineSheet, type RoutineDraft } from './RoutineSheet';
import { StatsTab } from './StatsTab';
import { Empty } from './ui';
import { CARD, LIFT, P, S } from './kit';

const TABS: [BookTab, string][] = [['stats', 'Statistiques'], ['routines', 'Routines'], ['exos', 'Exercices'], ['measures', 'Mesures']];
export const STAR = '#FFD60A';

export function BookScreen() {
  const tab = useSportUI(s => s.tab);
  const { vibrateLight } = useHaptics();
  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      <div className="flex-shrink-0 px-4 pb-3 pt-safe">
        <h1 className="flex h-11 items-center text-[24px] font-bold" style={P}>Carnet d’entraînement</h1>
        <div role="group" aria-label="Carnet d’entraînement" className="mt-1 flex rounded-full p-[3px]" style={CARD}>
          {TABS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => { vibrateLight(); useSportUI.getState().go('book', id); }}
              className="min-h-[38px] flex-auto rounded-full px-1 text-[14px] font-semibold tap44" style={tab === id ? { ...LIFT, ...P } : S}>{label}</button>
          ))}
        </div>
      </div>
      <div key={tab} className="min-h-0 flex-1 overflow-y-auto scroll-touch px-4 pt-1" style={{ paddingBottom: 'calc(var(--bar-bottom) + 190px)' }}>
        {tab === 'stats' ? <StatsTab /> : tab === 'routines' ? <RoutinesTab /> : tab === 'exos' ? <ExosTab /> : <MeasuresTab />}
      </div>
    </div>
  );
}

function RoutinesTab() {
  const routines = selectRoutines(useGym(s => s.items));
  const loaded = useGym(s => s.loaded);
  const create = useSportUI(s => s.create);
  const [draft, setDraft] = useState<RoutineDraft | null>(null);
  const [swiped, setSwiped] = useState<string | null>(null);
  const [held, setHeld] = useState<Routine | null>(null);
  const close = () => { setDraft(null); useSportUI.getState().done(); };
  return (
    <>
      {routines.length ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5 wide:grid-cols-[repeat(2,minmax(0,1fr))]">
          {routines.map(r => <RoutineCard key={r.id} r={r} swiped={swiped} setSwiped={setSwiped} held={held?.id === r.id} onOpen={() => setDraft(r)} onHold={() => setHeld(r)} />)}
        </div>
      ) : loaded && <Empty Icon={ClipboardList} text="Prépare ta première séance." action="Créer une routine" onAction={() => setDraft({})} />}
      <RoutineSheet draft={draft ?? (create === 'routine' ? NEW : null)} onClose={close} />
      <ActionBar title={held?.name ?? null} actions={held ? routineActions(() => held) : []} onClose={() => setHeld(null)} />
    </>
  );
}
const NEW: RoutineDraft = {};

function RoutineCard({ r, swiped, setSwiped, held, onOpen, onHold }: { r: Routine; swiped: string | null; setSwiped: (id: string | null) => void; held: boolean; onOpen: () => void; onHold: () => void }) {
  const { vibrateMedium } = useHaptics();
  const press = useLongPress(() => { vibrateMedium(); onHold(); });
  return (
    <div {...press} className="rounded-3xl" style={{ boxShadow: held ? '0 0 0 2px var(--accent-color)' : 'none' }}>
      <SwipeToDeleteRow id={r.id} openId={swiped} setOpenId={setSwiped} onDelete={() => removeRoutine(r)} onTap={onOpen}>
        <button type="button" className="block w-full rounded-2xl px-4 py-3.5 text-left" style={CARD}>
          <span className="mb-2.5 flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate text-[18px] font-bold" style={P}>{r.name}</span>
            <span className="flex-shrink-0 text-[14px]" style={S}>{plural(r.items.length, 'exercice')}</span>
          </span>
          <ExoStrip items={r.items} />
        </button>
      </SwipeToDeleteRow>
    </div>
  );
}

function ExosTab() {
  const favs = selectFavorites(useGym(s => s.items));
  const create = useSportUI(s => s.create);
  const [draft, setDraft] = useState<ExoDraft | null>(null);
  const { vibrateLight } = useHaptics();
  return (
    <>
      <ExoList bg={CARD}
        row={e => (
          <ExoRow exo={e} onTap={() => { vibrateLight(); useSportUI.getState().openExo(e.id); }} right={
            <button type="button" aria-label={`Favori : ${e.name}`} aria-pressed={favs.has(e.id)} onClick={() => { vibrateLight(); toggleFavorite(e.id); }} className="flex h-11 w-11 flex-shrink-0 items-center justify-center">
              <Star size={21} color={favs.has(e.id) ? STAR : 'var(--text-secondary)'} fill={favs.has(e.id) ? STAR : 'none'} />
            </button>} />
        )}
        none={(text, filter) => <NoExo text={text} filter={filter} onCreate={() => { primeKeyboard('text'); setDraft({ name: text }); }} />} />
      <ExoForm draft={draft ?? (create === 'exo' ? NEW_EXO : null)} onClose={() => { setDraft(null); useSportUI.getState().done(); }} />
    </>
  );
}
const NEW_EXO: ExoDraft = {};
