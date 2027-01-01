// Entraînement : là où on lance une séance. Celle du jour, une de ses routines, ou un entraînement libre.
import { useMemo } from 'react';
import { Check, ChevronRight, Play, Plus } from 'lucide-react';
import { toLocalDateStr } from '@/lib/dateUtils';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { applyGroups } from '@/sport/groups';
import { sportMeta } from '@/sport/icons';
import { startSession } from '@/sport/gym/actions';
import { useLive } from '@/sport/gym/live';
import { selectRoutines, useGym } from '@/sport/gym/store';
import { useSportUI } from '@/sport/gym/ui';
import { useHaptics } from '@/hooks/useHaptics';
import { plannedRoutine, todayStrength } from '@/sport/gym/today';
import { isGymType } from '@/sport/gym/types';
import { ExoStrip } from './ExoStrip';
import { routineTotal } from './routineText';
import { Big, H3 } from './ui';
import { CARD, P, S, SOFT } from './kit';

export function TrainScreen() {
  const tasks = useAppStore(s => s.tasks);
  const workouts = useSportStore(s => s.workouts), plan = useSportStore(s => s.plan);
  const items = useGym(s => s.items);
  const live = useLive(s => s.live);
  const today = toLocalDateStr();
  const units = useMemo(() => applyGroups(workouts, plan.groups), [workouts, plan.groups]);
  const s = useMemo(() => todayStrength(plan, units, tasks, today), [plan, units, tasks, today]);
  const routine = s && plannedRoutine(items, plan, s.plannedDate);
  const others = selectRoutines(items).filter(r => r.id !== routine?.id || s?.state === 'done');
  const { vibrateLight } = useHaptics();
  const type = s && isGymType(s.type) ? s.type : 'gym';
  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      <div className="flex-shrink-0 px-4 pb-3 pt-safe"><h1 className="flex h-11 items-center text-[28px] font-bold tracking-tight" style={P}>Entraînement</h1></div>
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto scroll-touch px-4" style={{ paddingBottom: 'calc(var(--bar-bottom) + 190px)' }}>
        {s && (s.state === 'done' ? (
          <button type="button" onClick={() => useSportStore.getState().setFocusDate(s.plannedDate)} className="flex min-h-[76px] w-full items-center gap-3 rounded-3xl px-4 text-left" style={CARD}>
            <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: '#30D15833', color: 'var(--success-ink)' }}><Check size={22} strokeWidth={3} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[18px] font-bold" style={P}>{s.workout?.title}</span><span className="text-[14px]" style={S}>Faite, bravo</span></span>
            <ChevronRight size={18} style={S} />
          </button>
        ) : (
          <div className="rounded-3xl p-4" style={CARD}>
            <p className="text-[15px] font-semibold" style={{ color: 'var(--accent-ink)' }}>Aujourd’hui</p>
            <h2 className="break-words text-[28px] font-bold leading-tight" style={P}>{routine?.name ?? sportMeta(s.type).title}</h2>
            {routine && <><p className="mb-3 mt-1 text-[15px]" style={S}>{routineTotal(routine.items)}</p><ExoStrip items={routine.items} /></>}
            <div className="mt-4">{live ? <Big onClick={() => useLive.getState().show('live')}>Reprendre la séance</Big> : <Big onClick={() => startSession(routine?.id ?? null, type)}>Commencer</Big>}</div>
          </div>
        ))}
        {!live && (
          <button type="button" onClick={() => startSession(null, type)} className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-3xl text-[17px] font-semibold" style={{ ...CARD, ...P }}>
            <Plus size={20} /> Entraînement libre
          </button>
        )}
        {!live && (others.length > 0 ? (
          <div className="pt-3">
            <div className="mb-2.5"><H3>Mes routines</H3></div>
            <div className="space-y-2.5">
              {others.map(r => (
                <button key={r.id} type="button" aria-label={`Commencer ${r.name}`} onClick={() => { vibrateLight(); startSession(r.id, type); }} className="flex w-full items-center gap-3 rounded-3xl p-4 text-left" style={CARD}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[18px] font-bold" style={P}>{r.name}</span>
                    <span className="mb-2.5 block text-[14px]" style={S}>{routineTotal(r.items)}</span>
                    <ExoStrip items={r.items} max={6} />
                  </span>
                  <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full" style={SOFT} aria-hidden><Play size={19} fill="currentColor" style={P} /></span>
                </button>
              ))}
            </div>
          </div>
        ) : !routine && (
          <button type="button" onClick={() => { useSportUI.getState().go('book', 'routines'); useSportUI.getState().plus(); }} className="min-h-[48px] w-full px-4 text-[15px] font-semibold" style={{ color: 'var(--accent-ink)' }}>Créer ma première routine</button>
        ))}
      </div>
    </div>
  );
}
