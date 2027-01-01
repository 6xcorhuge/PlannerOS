// Récupère les séances Hevy (lancement, retour sur l'app, toutes les 5 min)
// et coche la tâche sport du jour quand une séance correspondante arrive.
import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { getTasksForDate, timeToMinutes, toLocalDateStr } from '@/lib/dateUtils';
import { callHevy, isSportTask, workoutDate } from '@/sport/hevy';
import { buildExercises, progressMessages } from '@/sport/progress';
import { isDone, readLinked, writeLinked } from '@/sport/taskLink';

const PERIODIC_MS = 5 * 60_000;
const LOOKBACK_DAYS = 7;

export function HevyManager() {
  const { syncCode, tasks } = useAppStore(useShallow(s => ({ syncCode: s.settings.syncCode, tasks: s.tasks })));
  const { connected, gym, workouts, load, pull } = useSportStore(
    useShallow(s => ({ connected: s.connected || s.garminConnected, gym: s.gym.length > 0, workouts: s.workouts, load: s.load, pull: s.pull }))
  );

  useEffect(() => { void load(); }, [load]);

  // Planning sport partagé entre appareils (même sans Hevy relié)
  useEffect(() => {
    if (!syncCode) return;
    void callHevy(syncCode, 'plan').then(r => useSportStore.getState().mergePlan(r.plan)).catch(() => undefined);
  }, [syncCode]);

  // Nouvel appareil : Hevy ou Garmin est peut-être déjà relié ailleurs. Ses séances PlannerOS arrivent d'abord, et
  // l'onglet Sport ne montre alors plus les cartes qui posaient la question
  useEffect(() => {
    if (!syncCode || useSportStore.getState().connected || useSportStore.getState().garminConnected) return;
    void callHevy(syncCode, 'status').then(r => { const s = useSportStore.getState(); if (r.connected) s.setConnected(true); if (r.garmin) s.setGarminConnected(true); }).catch(() => undefined);
  }, [syncCode]);

  useEffect(() => {
    if (!syncCode || !connected) return;
    const run = () => { if (navigator.onLine && document.visibilityState === 'visible') void pull(syncCode); };
    run();
    const id = window.setInterval(run, PERIODIC_MS);
    document.addEventListener('visibilitychange', run);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', run); };
  }, [syncCode, connected, pull]);

  // Messages de progrès : chaque nouvelle séance est comparée à la précédente du même exercice
  useEffect(() => {
    if (!workouts.length) return;
    const st = useSportStore.getState();
    const ids = workouts.map(w => w.id);
    if (st.seen === null) {
      // Premier passage : on ne rejoue pas tout l'historique
      st.addMessages([], ids);
      return;
    }
    const fresh = workouts.filter(w => !st.seen!.includes(w.id));
    if (!fresh.length) return;
    const exercises = buildExercises(workouts, st.templates);
    // Seulement les séances récentes (un import d'historique ne déclenche pas de messages)
    // (les séances PlannerOS montrent leurs médailles, pas de message)
    const recent = fresh.filter(w => !w.gym && Date.now() - Date.parse(w.end_time) < 3 * 86_400_000);
    const msgs = recent.flatMap(w => progressMessages(exercises, w.id).map(m => ({
      id: `${w.id}-${m.exerciseKey}`, at: Date.parse(w.end_time) || Date.now(), text: m.text, exerciseKey: m.exerciseKey, read: false,
    })));
    st.addMessages(msgs, [...new Set([...st.seen, ...ids])]);
  }, [workouts]);

  // Lien avec l'agenda : chaque séance récente coche la tâche sport la plus proche du même jour
  useEffect(() => {
    // Une séance PlannerOS coche sa tâche même sans Hevy ni Garmin
    if (!(connected || gym) || !workouts.length || !tasks.length) return;
    const linked = readLinked();
    const minDate = toLocalDateStr(new Date(Date.now() - LOOKBACK_DAYS * 86_400_000));
    const used = new Set(Object.values(linked));
    const actions: { id: string; date: string }[] = [];
    for (const w of workouts) {
      const date = workoutDate(w);
      if (linked[w.id] || date < minDate) continue;
      const start = new Date(w.start_time);
      const startMin = start.getHours() * 60 + start.getMinutes();
      const target = getTasksForDate(tasks, date)
        .filter(t => isSportTask(t) && !isDone(t, date) && !used.has(`${t.id}@${date}`))
        .sort((a, b) =>
          Math.abs((a.startTime ? timeToMinutes(a.startTime) : 720) - startMin) -
          Math.abs((b.startTime ? timeToMinutes(b.startTime) : 720) - startMin))[0];
      linked[w.id] = target ? `${target.id}@${date}` : '-';
      if (target) { used.add(linked[w.id]); actions.push({ id: target.id, date }); }
    }
    // Enregistré AVANT de cocher : jamais deux fois la même séance
    writeLinked(linked);
    if (!actions.length) return;
    void (async () => {
      const store = useAppStore.getState();
      for (const a of actions) {
        await store.toggleTaskComplete(a.id, a.date);
        const baseId = a.id.split('__')[0];
        const base = useAppStore.getState().tasks.find(t => t.id === baseId);
        if (base) await useAppStore.getState().updateTask(baseId, {
          sportAutoDates: [...new Set([...(base.sportAutoDates ?? []), a.date])],
        });
      }
    })();
  }, [connected, gym, workouts, tasks]);

  return null;
}
