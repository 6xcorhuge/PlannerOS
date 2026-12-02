// Activité reçue, en attente : l'ajouter seule, ou en groupe avec d'autres activités du même moment.
import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { validateActivities } from '@/sport/actions';
import { workoutDate, type HevyWorkout } from '@/sport/hevy';
import { isPending, isPlannedDate, taskForPlanned } from '@/sport/plan';
import { sportMeta } from '@/sport/icons';
import { useHaptics } from '@/hooks/useHaptics';
import { BottomSheet } from './BottomSheet';
import { ActivityLine, ActivityPicker } from './ActivityPicker';

export function PendingSheet({ workout, onClose, onView }: { workout: HevyWorkout | null; onClose: () => void; onView: (w: HevyWorkout) => void }) {
  const accent = useAppStore(s => s.settings.accentColor);
  const tasks = useAppStore(s => s.tasks);
  const { plan, workouts } = useSportStore(useShallow(s => ({ plan: s.plan, workouts: s.workouts })));
  const { vibrateMedium } = useHaptics();
  const [grouping, setGrouping] = useState(false);
  const day = workout ? workoutDate(workout) : '';
  const planned = !!workout && isPlannedDate(plan, day);
  // Autres activités du même moment (même jour ou à moins de 3 h), pas déjà regroupées
  const others = useMemo(() => {
    if (!workout) return [];
    const grouped = new Set(Object.values(plan.groups ?? {}).flatMap(g => g.members));
    return workouts.filter(w => !grouped.has(w.id) &&
      (workoutDate(w) === day || Math.abs(Date.parse(w.start_time) - Date.parse(workout.start_time)) <= 3 * 3600_000))
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [workout, workouts, plan.groups, day]);
  const title = planned ? taskForPlanned(tasks, day)?.title ?? sportMeta(plan.days[String(parseISO(day).getDay())]).title : workout?.title ?? '';
  const close = () => { setGrouping(false); onClose(); };
  const add = (ids: string[], groupTitle?: string) => {
    vibrateMedium();
    validateActivities(ids, { groupTitle, target: planned ? day : undefined });
    close();
  };

  return (
    <BottomSheet open={!!workout} onClose={close} height="80dvh" z={60}
      header={<h2 className="px-5 pb-2 text-[20px] font-bold" style={{ color: 'var(--text-primary)' }}>Activité reçue</h2>}>
      {workout && (
        <div className="space-y-2 px-5 pb-8">
          <button type="button" className="block w-full" onClick={() => onView(workout)}>
            <ActivityLine w={workout} pending={isPending(plan, workout.id)} />
          </button>
          {isPending(plan, workout.id) && (
            <p className="px-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Ajoutée automatiquement à {format((plan.pending?.[workout.id] ?? Date.now()) + 2 * 3600_000, 'HH:mm')} si tu ne fais rien.
            </p>
          )}
          {grouping ? (
            <ActivityPicker items={others} defaultTitle={title} initial={[workout.id]}
              confirmLabel={n => (n > 1 ? `Regrouper ${n} activités` : 'Ajouter cette activité')}
              onConfirm={(ids, t) => add(ids, ids.length > 1 ? t : undefined)} />
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button type="button" onClick={() => add([workout.id])} className="rounded-2xl py-3.5 text-[15px] font-semibold text-white"
                style={{ backgroundColor: accent }}>Ajouter seule</button>
              <button type="button" disabled={others.length < 2} onClick={() => setGrouping(true)}
                className="rounded-2xl py-3.5 text-[15px] font-semibold disabled:opacity-40"
                style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Ajouter en groupe</button>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
