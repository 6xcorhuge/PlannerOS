// Focus d'une tâche seule de l'agenda (sans étapes) : même écran que la file, avec une seule bulle.
// Une respiration de 5 s, puis le temps démarre tout seul : le temps restant du créneau si la tâche a déjà commencé, sinon
// sa durée complète. Toucher le temps pour changer (chrono, pomodoro).
// Le temps est calculé à partir de l'heure réelle (pas d'un compteur) : il reste exact même si le téléphone se
// verrouille ou si l'app passe en arrière-plan.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { useQueueStore, type Pomodoro } from '@/store/useQueueStore';
import { useAppStore } from '@/store/useAppStore';
import { listsOf, queueOf } from '@/lib/queue';
import { playCompletionSound, playFocusEndSound } from '@/lib/audio';
import { minutesToTime, timeToMinutes, toLocalDateStr } from '@/lib/dateUtils';
import { useHaptics } from '@/hooks/useHaptics';
import { closeFocusLog, heartbeatFocusLog, pauseFocusLog, resumeFocusLog, startFocusLog } from '@/lib/focusLogs';
import type { TaskItem } from '@/types';
import { FocusStage, type TimerOption } from './FocusStage';
import { FILL_MS } from './useFocusQueue';

const BREATH_SECONDS = 5;
const MIN = 60_000;
const POMOS: Pomodoro[] = [{ work: 25, rest: 5 }, { work: 50, rest: 10 }, { work: 90, rest: 15 }];
type Kind = 'remaining' | 'full' | 'chrono' | 'pomodoro';
/** Minuteur choisi : `base` = travail déjà fait avant ce choix, `target` = durée visée (temps restant, durée complète) */
interface Run { kind: Kind; target: number; base: number; startedAt: number; pausedTotal: number }

export function FocusTimer() {
  const { focusTaskId, focusDate, tasks } = useAppStore(useShallow(s => ({ focusTaskId: s.focusTaskId, focusDate: s.focusDate, tasks: s.tasks })));
  const task = tasks.find(t => t.id === focusTaskId);
  return (
    <AnimatePresence>
      {focusTaskId && task && (
        <motion.div key={focusTaskId} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 31 }}
          className="fixed inset-0 z-50" role="dialog" aria-label="Focus">
          <FocusSession task={task} date={focusDate ?? task.date ?? toLocalDateStr()} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FocusSession({ task, date }: { task: TaskItem; date: string }) {
  const { tasks, settings, stopFocus, toggleTaskComplete, updateTask } = useAppStore(useShallow(s => ({
    tasks: s.tasks, settings: s.settings, stopFocus: s.stopFocus, toggleTaskComplete: s.toggleTaskComplete, updateTask: s.updateTask,
  })));
  const pomo = useQueueStore(s => s.pomo);
  const openQueue = useQueueStore(s => s.openQueue);
  const queueCount = queueOf(listsOf(tasks, toLocalDateStr())).length;
  const reduced = useReducedMotion();
  const { vibrateLight, vibrateMedium, vibrateSuccess } = useHaptics();

  const [now, setNow] = useState(() => Date.now());
  const [openedAt] = useState(() => Date.now());
  const [run, setRun] = useState<Run | null>(null); // null : respiration
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [filling, setFilling] = useState(false);
  /** Terminée : minutes visées et réelles, pour l'écran de fin et pour annuler */
  const [end, setEnd] = useState<{ at: number; planned: number; actual: number; sessionAt: number | null; toggled: boolean } | null>(null);
  const [canUndo, setCanUndo] = useState(false);

  const duration = Math.max(1, task.durationMinutes || 25);
  // Fin prévue de l'occurrence, si la tâche est en cours en ce moment
  const slotEnd = (() => {
    if (!task.startTime || task.isAllDay || date !== toLocalDateStr()) return null;
    const [y, m, d] = date.split('-').map(Number);
    const start = new Date(y, m - 1, d).getTime() + timeToMinutes(task.startTime) * MIN;
    return now >= start ? start + task.durationMinutes * MIN : null;
  })();
  const slotLeft = slotEnd ? Math.floor((slotEnd - now) / MIN) : 0;

  const elapsed = run ? Math.max(0, (end?.at ?? pausedAt ?? now) - run.startedAt - run.pausedTotal) : 0;
  // Pomodoro : le repos ne compte pas comme du travail
  const work = pomo.work * MIN, cycle = (pomo.work + pomo.rest) * MIN;
  const inCycle = elapsed % cycle;
  const resting = run?.kind === 'pomodoro' && inCycle >= work;
  const worked = !run ? 0 : run.base + (run.kind === 'pomodoro' ? Math.floor(elapsed / cycle) * work + Math.min(inCycle, work) : elapsed);
  const counting = run?.kind === 'remaining' || run?.kind === 'full';
  const left = counting ? run!.target - elapsed : 0;

  // ─── Journal Focus : une ligne par session ───
  const log = useRef<Promise<string> | null>(null);
  const openLog = () => {
    if (log.current) return;
    const cat = (settings.categories ?? []).find(c => c.id === task.categoryId)?.name ?? null;
    log.current = startFocusLog(task, date, duration, cat);
  };
  const withLog = (f: (id: string) => Promise<void>) => { void log.current?.then(f); };
  const closeLog = (status: 'finished' | 'cancelled') => { const l = log.current; log.current = null; void l?.then(id => closeFocusLog(id, status)); };

  const start = (kind: Kind) => {
    const t = Date.now();
    setNow(t); setPausedAt(null);
    setRun({ kind, base: worked, startedAt: t, pausedTotal: 0, target: kind === 'remaining' && slotEnd ? Math.max(MIN, slotEnd - t) : duration * MIN });
    if (log.current) withLog(resumeFocusLog); else openLog();
  };
  const begin = () => { if (!run) start(slotLeft >= 1 && slotLeft <= task.durationMinutes - 2 && task.focusMode !== 'full' ? 'remaining' : 'full'); };
  const choose = (kind: Kind, p?: Pomodoro) => {
    vibrateMedium();
    if (p) useQueueStore.getState().setPomo(p);
    if ((kind === 'remaining' || kind === 'full') && task.focusMode !== kind) void updateTask(task.id, { focusMode: kind });
    start(kind);
  };

  // Rafraîchit l'affichage ; l'heure réelle fait foi
  useEffect(() => {
    if (end) return;
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [end]);
  // Fin de la respiration
  const breathDone = now - openedAt >= BREATH_SECONDS * 1000;
  useEffect(() => { if (!run && breathDone) begin(); }, [run, breathDone]); // eslint-disable-line react-hooks/exhaustive-deps

  // Temps écoulé : un signal, une seule fois, puis on compte le dépassement
  const over = counting && left <= 0 && !end;
  useEffect(() => {
    if (!over) return;
    if (settings.soundEnabled) playFocusEndSound();
    vibrateSuccess();
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  // Pomodoro : changement de phase
  const wasResting = useRef(false);
  useEffect(() => {
    if (resting === wasResting.current) return;
    wasResting.current = resting;
    if (run?.kind !== 'pomodoro' || end) return;
    vibrateMedium();
    if (settings.soundEnabled) playCompletionSound(settings.soundPreset);
    withLog(resting ? pauseFocusLog : resumeFocusLog);
  }, [resting]); // eslint-disable-line react-hooks/exhaustive-deps

  // Signe de vie toutes les 15 s pendant le travail (et quand l'app passe en arrière-plan)
  const active = !!run && !pausedAt && !resting && !end;
  useEffect(() => {
    if (!active) return;
    const beat = () => withLog(heartbeatFocusLog);
    const id = window.setInterval(beat, 15_000);
    document.addEventListener('visibilitychange', beat);
    window.addEventListener('pagehide', beat);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', beat); window.removeEventListener('pagehide', beat); };
  }, [active]);

  const toggle = () => {
    vibrateLight();
    if (!run) { begin(); return; }
    const t = Date.now();
    setNow(t);
    if (pausedAt) {
      setRun({ ...run, pausedTotal: run.pausedTotal + (t - pausedAt) });
      setPausedAt(null);
      if (!resting) withLog(resumeFocusLog);
    } else {
      setPausedAt(t);
      withLog(pauseFocusLog);
    }
  };

  const doneOn = (t: TaskItem) => (t.recurrence !== 'none' ? !!t.completedDates?.includes(date) : t.completed);
  const busy = useRef(false);
  const finish = async () => {
    if (busy.current || end || !run) return;
    busy.current = true;
    vibrateSuccess();
    if (settings.soundEnabled) playCompletionSound(settings.soundPreset);
    const at = pausedAt ?? Date.now();
    setFilling(true);
    await new Promise(r => window.setTimeout(r, reduced ? 0 : FILL_MS));
    closeLog('finished');
    const live = useAppStore.getState().tasks.find(t => t.id === task.id) ?? task;
    // En « temps restant », on compare au temps visé (sinon l'estimation serait faussée)
    const planned = Math.round((run.kind === 'remaining' ? run.target + run.base : duration * MIN) / MIN), actual = Math.round(worked / MIN);
    const sessionAt = actual >= 1 ? Date.now() : null;
    if (sessionAt) await updateTask(task.id, { focusSessions: [...(live.focusSessions ?? []), { date, plannedMinutes: planned, actualMinutes: actual, endedAt: sessionAt }].slice(-50) });
    const toggled = !doneOn(live);
    if (toggled) await toggleTaskComplete(task.id, date);
    setEnd({ at, planned, actual, sessionAt, toggled });
    setFilling(false); setCanUndo(true);
    busy.current = false;
  };
  useEffect(() => { if (!canUndo) return; const id = window.setTimeout(() => setCanUndo(false), 7000); return () => window.clearTimeout(id); }, [canUndo]);
  // Annuler : la tâche est décochée et le temps reprend là où il en était
  const undo = async () => {
    if (!end || !run) return;
    vibrateLight(); setCanUndo(false);
    const live = useAppStore.getState().tasks.find(t => t.id === task.id) ?? task;
    if (end.toggled && doneOn(live)) await toggleTaskComplete(task.id, date);
    if (end.sessionAt) await updateTask(task.id, { focusSessions: (live.focusSessions ?? []).filter(s => s.endedAt !== end.sessionAt) });
    const t = Date.now();
    setRun({ ...run, pausedTotal: run.pausedTotal + (t - end.at) });
    setPausedAt(null); setNow(t); setEnd(null);
    openLog();
  };

  const close = () => { closeLog('cancelled'); stopFocus(); };

  const total = run?.kind === 'pomodoro' ? (resting ? pomo.rest * MIN : work) : run?.target ?? duration * MIN;
  const time = !run ? duration * MIN : run.kind === 'chrono' ? worked : run.kind === 'pomodoro' ? (resting ? cycle - inCycle : work - inCycle) : Math.abs(left);
  const progress = !run ? 0 : run.kind === 'chrono' ? (worked % (60 * MIN)) / (60 * MIN) : run.kind === 'pomodoro' ? 1 - time / total : Math.max(0, Math.min(1, run.kind === 'remaining' ? 1 - left / (duration * MIN) : elapsed / total)); // temps restant : le créneau déjà entamé compte
  const hours = task.startTime && !task.isAllDay ? `${task.startTime} – ${minutesToTime((timeToMinutes(task.startTime) + task.durationMinutes) % 1440)}` : undefined;
  const timers: TimerOption[] = [
    ...(slotLeft >= 1 ? [{ key: 'reste', name: 'Temps restant', value: `${slotLeft} min`, on: run?.kind === 'remaining', run: () => choose('remaining') }] : []),
    { key: 'complet', name: 'Durée complète', value: `${duration} min`, on: run?.kind === 'full', run: () => choose('full') },
    { key: 'chrono', name: 'Chrono', on: run?.kind === 'chrono', run: () => choose('chrono') },
    { key: 'pomodoro', name: 'Pomodoro', value: `${pomo.work} / ${pomo.rest}`, on: run?.kind === 'pomodoro', run: () => choose('pomodoro') },
  ];
  const chips = run?.kind === 'pomodoro' ? POMOS.map(x => ({ key: `${x.work}`, name: `${x.work} / ${x.rest}`, on: x.work === pomo.work, run: () => choose('pomodoro', x) })) : undefined;

  return (
    <FocusStage
      nodes={[{ id: task.id, title: task.title, label: hours, icon: task.icon, color: task.color, done: !!end }]} center={0} ended={!!end}
      title={end ? 'C’est fait' : undefined}
      label={end ? (end.actual >= 1 ? `${end.actual} min sur ${end.planned} prévues` : hours) : resting ? 'Repos' : undefined}
      timeMs={time} over={over} progress={progress} running={!pausedAt} resting={resting} filling={filling ? task.id : null}
      breath={run ? null : { word: now - openedAt < BREATH_SECONDS * 500 ? 'Inspire' : 'Expire', seconds: BREATH_SECONDS, skip: begin }}
      onToggle={toggle} onDone={() => void finish()} onUndo={canUndo ? () => void undo() : null}
      timers={run ? timers : []} chips={chips} onQueue={queueCount > 0 ? () => openQueue() : undefined} onClose={close}
    />
  );
}
