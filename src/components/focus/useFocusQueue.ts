// Moteur du Focus sur la file : étape en cours, temps, ordre, ajout, annulation. Aucun affichage ici (voir FocusStage).
// Le temps qui compte est dans useQueueStore (survit à un rechargement) ; l'ordre est porté par SubTask.rank.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useQueueStore, type Pomodoro, type QueueRun } from '@/store/useQueueStore';
import { useHaptics } from '@/hooks/useHaptics';
import { playCompletionSound } from '@/lib/audio';
import { generateId, isSubtaskDone, timeToMinutes, toLocalDateStr } from '@/lib/dateUtils';
import { listsOf, queueOf, rankFor, reorderUpdates, type QueueItem } from '@/lib/queue';
import type { SubTask, TaskItem } from '@/types';

export type Where = 'now' | 'next' | 'end';
export interface QueueNode { task: TaskItem; sub: SubTask; done: boolean }
/** Durée du remplissage de l'anneau avant de passer à la suivante */
export const FILL_MS = 520;
const nowMs = () => Date.now();

/** `auto` : le temps démarre seul (plein écran) */
export function useFocusQueue(onlyTaskId: string | null | undefined, auto: boolean) {
  const reduced = useReducedMotion();
  const { tasks, settings, updateTask, toggleTaskComplete } = useAppStore(useShallow(s => ({
    tasks: s.tasks, settings: s.settings, updateTask: s.updateTask, toggleTaskComplete: s.toggleTaskComplete,
  })));
  const q = useQueueStore(useShallow(s => ({
    filter: s.filter, setFilter: s.setFilter, run: s.run, setRun: s.setRun, mode: s.mode, setMode: s.setMode,
    pomo: s.pomo, setPomo: s.setPomo, pomoState: s.pomoState, setPomoState: s.setPomoState,
    onlyDate: s.onlyDate, bloc: s.bloc, setBloc: s.setBloc,
  })));
  const { run, setRun, pomo, pomoState, setPomoState, bloc, setBloc } = q;
  const { vibrateLight, vibrateMedium, vibrateSuccess } = useHaptics();
  const today = toLocalDateStr();

  // Lancée depuis l'agenda : la date de l'occurrence (tâche récurrente : coches propres à ce jour)
  const occ = q.onlyDate ?? today;
  const baseOnly = onlyTaskId ? tasks.find(x => x.id === onlyTaskId) ?? null : null;
  const dateOf = (t: TaskItem) => (t.recurrence !== 'none' ? occ : t.date ?? today);
  // Listes de la file (ou la seule tâche lancée depuis l'agenda)
  const lists = useMemo(() => {
    if (baseOnly) {
      if (baseOnly.recurrence === 'none') return [baseOnly];
      return [{ ...baseOnly, completed: (baseOnly.completedDates ?? []).includes(occ),
        subtasks: baseOnly.subtasks.map(x => ({ ...x, completed: isSubtaskDone(baseOnly, x.id, occ) })) }];
    }
    return listsOf(tasks, today);
  }, [tasks, today, baseOnly, occ]);
  // Minuteur du créneau (temps restant / durée complète) : seulement pour une tâche de l'agenda avec une heure
  const blocTask = baseOnly && baseOnly.startTime && !baseOnly.isAllDay && baseOnly.durationMinutes > 0 ? baseOnly : null;
  const mode = q.mode === 'bloc' && !blocTask ? 'chrono' : q.mode;
  const full = useMemo(() => queueOf(lists), [lists]);
  const active = q.filter && lists.some(l => l.id === q.filter) ? q.filter : null;
  const shown = useMemo(() => (active ? lists.filter(l => l.id === active) : lists), [lists, active]);
  const items = useMemo(() => (active ? full.filter(x => x.task.id === active) : full), [full, active]);
  const current = items[0] ?? null;

  // Étapes finies pendant cette séance : une liste bouclée quitte la file, mais ses bulles restent sur la piste
  const [session, setSession] = useState<{ task: TaskItem; sub: SubTask }[]>([]);
  // Piste : les faites (dans l'ordre où elles ont été faites), puis la file
  const nodes: QueueNode[] = useMemo(() => {
    const here = new Set(shown.flatMap(t => t.subtasks.map(x => x.id)));
    const waiting = new Set(items.map(x => x.sub.id));
    const done = [
      ...session.filter(x => !here.has(x.sub.id) && !waiting.has(x.sub.id) && (!active || x.task.id === active)),
      ...shown.flatMap(t => t.subtasks.filter(x => x.completed).map(sub => ({ task: t, sub }))),
    ].sort((x, y) => (x.sub.doneAt ?? 0) - (y.sub.doneAt ?? 0));
    return [...done.map(x => ({ ...x, done: true })), ...items.map(x => ({ task: x.task, sub: x.sub, done: false }))];
  }, [shown, items, session, active]);

  // Suivantes : ordre local pendant le glisser, enregistré au lâcher
  const itemsKey = items.map(x => x.sub.id).join();
  const [restState, setRestState] = useState({ key: itemsKey, list: items.slice(1) });
  if (restState.key !== itemsKey) setRestState({ key: itemsKey, list: items.slice(1) });
  const rest = restState.list;
  const setRest = (list: QueueItem[]) => setRestState({ key: itemsKey, list });

  // Horloge (heure réelle)
  const ticking = !!run || !!pomoState?.endsAt;
  const [now, setNow] = useState(nowMs);
  useEffect(() => { if (!ticking) return; const id = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(id); }, [ticking]);

  const writeSubs = (taskId: string, subs: SubTask[]) => {
    const base = useAppStore.getState().tasks.find(x => x.id === taskId);
    // Récurrente : les coches vont dans l'occurrence, le reste (titres, temps, ordre) dans la tâche
    if (base && base.recurrence !== 'none') {
      const was = new Map(base.subtasks.map(x => [x.id, x.completed]));
      return updateTask(taskId, {
        subtasks: subs.map(x => ({ ...x, completed: was.get(x.id) ?? false })),
        subtaskDates: { ...(base.subtaskDates ?? {}), [occ]: subs.filter(x => x.completed).map(x => x.id) },
      });
    }
    return updateTask(taskId, { subtasks: subs });
  };
  const addTime = async (r: QueueRun) => {
    const t = useAppStore.getState().tasks.find(x => x.id === r.taskId);
    if (!t) return;
    const ms = Math.max(0, Date.now() - r.startedAt);
    // Directement sur la tâche : seules les durées changent (récurrente : les coches du jour restent intactes)
    await updateTask(t.id, { subtasks: t.subtasks.map(s => (s.id === r.subId ? { ...s, timeMs: (s.timeMs ?? 0) + ms } : s)) });
  };
  // La tâche en cours a changé (réordonnée, filtre) : le temps passé reste à l'ancienne, le chrono suit la nouvelle
  const resume = useRef(false);
  useEffect(() => {
    // Annulé après la toute dernière étape : le temps reprend sur l'étape revenue
    if (resume.current && current) { resume.current = false; if (!run && auto && mode !== 'pomodoro') { setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: Date.now() }); return; } }
    if (!run || !current || run.subId === current.sub.id) return;
    void addTime(run);
    setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.sub.id]);

  // Pomodoro : fin d'une phase → son, vibration, et on passe à l'autre (le repos ne compte pas)
  useEffect(() => {
    if (mode !== 'pomodoro' || !pomoState?.endsAt || now < pomoState.endsAt) return;
    vibrateMedium();
    if (settings.soundEnabled) playCompletionSound(settings.soundPreset);
    if (pomoState.phase === 'work') {
      if (run) void addTime(run);
      setRun(null);
      setPomoState({ phase: 'rest', endsAt: Date.now() + pomo.rest * 60000, leftMs: pomo.rest * 60000 });
    } else {
      if (current) setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: Date.now() });
      setPomoState({ phase: 'work', endsAt: Date.now() + pomo.work * 60000, leftMs: pomo.work * 60000 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  const stepRunning = !!run && run.subId === current?.sub.id;
  const running = mode === 'pomodoro' ? !!pomoState?.endsAt : stepRunning;
  // Bloc : début / fin du créneau ce jour-là
  const blocStart = blocTask ? (() => { const [y, m, d] = occ.split('-').map(Number); return new Date(y, m - 1, d).getTime() + timeToMinutes(blocTask.startTime!) * 60000; })() : 0;
  const blocEnd = blocTask ? blocStart + blocTask.durationMinutes * 60000 : 0;
  const remainingOk = !!blocTask && occ === today && now >= blocStart && now < blocEnd - 60000;
  const blocOn = !!blocTask && !!bloc && bloc.taskId === blocTask.id;
  const blocLeft = blocOn ? bloc!.leftMs ?? bloc!.endsAt - now : 0;
  const chooseBloc = (kind: 'remaining' | 'full') => {
    if (!blocTask || !current) return;
    vibrateMedium();
    const t = Date.now();
    setBloc({ kind, taskId: blocTask.id, endsAt: kind === 'remaining' ? blocEnd : t + blocTask.durationMinutes * 60000 });
    if (blocTask.focusMode !== kind) void updateTask(blocTask.id, { focusMode: kind });
    if (!stepRunning) setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: t });
    setNow(t);
  };
  // Fin du créneau : une alerte, puis le temps passe en « + »
  const blocAlerted = useRef(false);
  useEffect(() => {
    if (!blocOn) { blocAlerted.current = false; return; }
    if (blocLeft <= 0 && !blocAlerted.current) {
      blocAlerted.current = true;
      vibrateSuccess();
      if (settings.soundEnabled) playCompletionSound(settings.soundPreset);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocOn, blocLeft <= 0]);
  // Relancer : le temps de l'étape repart de zéro (et le minuteur / la phase pomodoro aussi), le chrono tourne
  const restart = async () => {
    if (!current) return;
    vibrateMedium();
    const t = Date.now();
    const base = useAppStore.getState().tasks.find(x => x.id === current.task.id);
    if (base) await updateTask(base.id, { subtasks: base.subtasks.map(x => (x.id === current.sub.id ? { ...x, timeMs: 0 } : x)) });
    if (mode === 'pomodoro') setPomoState({ phase: 'work', endsAt: t + pomo.work * 60000, leftMs: pomo.work * 60000 });
    if (mode === 'bloc' && blocTask && blocOn) setBloc({ kind: bloc!.kind, taskId: bloc!.taskId, endsAt: bloc!.kind === 'remaining' ? blocEnd : t + blocTask.durationMinutes * 60000 });
    setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: t });
    setNow(t);
  };
  const stepMs = (current?.sub.timeMs ?? 0) + (run && run.subId === current?.sub.id ? Math.max(0, now - run.startedAt) : 0);
  const phaseLeft = pomoState ? (pomoState.endsAt ? Math.max(0, pomoState.endsAt - now) : pomoState.leftMs) : pomo.work * 60000;
  const phaseTotal = (pomoState?.phase === 'rest' ? pomo.rest : pomo.work) * 60000;

  const startStop = async () => {
    if (!current) return;
    vibrateLight();
    setNow(Date.now());
    if (mode === 'bloc' && !blocOn) { chooseBloc(blocTask?.focusMode === 'full' || !remainingOk ? 'full' : 'remaining'); return; }
    if (mode !== 'pomodoro') {
      if (running && run) {
        // « Durée complète » : le compte à rebours s'arrête aussi ; « Temps restant » suit l'heure réelle
        if (blocOn && bloc!.kind === 'full') setBloc({ ...bloc!, leftMs: bloc!.endsAt - Date.now() });
        await addTime(run); setRun(null);
      } else {
        if (blocOn && bloc!.leftMs !== undefined) setBloc({ kind: bloc!.kind, taskId: bloc!.taskId, endsAt: Date.now() + bloc!.leftMs });
        setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: Date.now() });
      }
      return;
    }
    // Pomodoro : pause / reprise de la phase en cours
    if (running && pomoState) {
      if (run) { await addTime(run); setRun(null); }
      setPomoState({ ...pomoState, endsAt: null, leftMs: Math.max(0, (pomoState.endsAt ?? 0) - Date.now()) });
    } else {
      const st = pomoState ?? { phase: 'work' as const, endsAt: null, leftMs: pomo.work * 60000 };
      setPomoState({ ...st, endsAt: Date.now() + st.leftMs });
      if (st.phase === 'work') setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: Date.now() });
    }
  };
  // Choix du minuteur : il démarre tout de suite
  const pick = async (m: 'remaining' | 'full' | 'chrono' | 'pomodoro', p: Pomodoro = pomo) => {
    if (!current) return;
    vibrateMedium();
    if (run && m !== 'chrono') await addTime(run);
    const t = Date.now();
    setNow(t);
    if (m === 'remaining' || m === 'full') { q.setMode('bloc'); chooseBloc(m); }
    else q.setMode(m);
    if (m === 'pomodoro') { q.setPomo(p); setPomoState({ phase: 'work', endsAt: t + p.work * 60000, leftMs: p.work * 60000 }); }
    if (!run || m !== 'chrono') setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: t });
  };
  // Le temps démarre tout seul à l'ouverture (pas dans le volet de la boîte, toujours affiché)
  const started = useRef(false);
  useEffect(() => {
    if (!auto || started.current || !current) return;
    started.current = true;
    // Chrono oublié (app fermée depuis des heures) : on ne compte pas la nuit
    if (run && Date.now() - run.startedAt > 4 * 3600000) setRun(null);
    else if (run && run.subId === current.sub.id) return;
    if (mode !== 'pomodoro' || !pomoState?.endsAt) void startStop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, current?.sub.id]);
  /** En quittant : le temps passé est gardé, puis tout s'arrête */
  const leave = async () => {
    if (!run && !pomoState?.endsAt) return;
    if (run) { setRun(null); await addTime(run); }
    if (pomoState?.endsAt) setPomoState({ ...pomoState, endsAt: null, leftMs: Math.max(0, pomoState.endsAt - Date.now()) });
    if (blocOn && bloc!.kind === 'full' && bloc!.leftMs === undefined) setBloc({ ...bloc!, leftMs: bloc!.endsAt - Date.now() });
  };

  // Annuler le dernier « Terminé » ou la dernière suppression
  const [undo, setUndo] = useState<{ task: TaskItem } | null>(null);
  useEffect(() => { if (!undo) return; const id = window.setTimeout(() => setUndo(null), 7000); return () => window.clearTimeout(id); }, [undo]);

  /** Étape dont l'anneau est en train de se remplir */
  const [filling, setFilling] = useState<string | null>(null);
  const busyRef = useRef(false);
  const done = async () => {
    // Garde immédiate (deux appuis rapides ne valident qu'une étape)
    if (!current || busyRef.current) return;
    busyRef.current = true;
    try {
      const { task, sub } = current;
      setFilling(sub.id);
      vibrateSuccess();
      if (settings.soundEnabled) playCompletionSound(settings.soundPreset);
      await new Promise(res => window.setTimeout(res, reduced ? 0 : FILL_MS));
      // État relu après l'animation : rien de ce qui a changé entre-temps n'est perdu
      const st = useQueueStore.getState(), live = st.run;
      const base = useAppStore.getState().tasks.find(x => x.id === task.id);
      if (!base) return;
      const doneSet = new Set(task.subtasks.filter(x => x.completed).map(x => x.id));
      const extra = live && live.subId === sub.id ? Math.max(0, Date.now() - live.startedAt) : 0;
      const before = base.subtasks.map(x => ({ ...x, completed: base.recurrence === 'none' ? x.completed : doneSet.has(x.id), ...(x.id === sub.id ? { timeMs: (x.timeMs ?? 0) + extra } : {}) }));
      const subs = before.map(x => (x.id === sub.id ? { ...x, completed: true, doneAt: Date.now() } : x));
      const allDone = subs.every(x => x.completed);
      setSession(l => [...l.filter(x => !subs.some(y => y.id === x.sub.id)), ...subs.filter(x => (allDone ? x.completed : x.id === sub.id)).map(x => ({ task, sub: x }))]);
      const next = items.find(x => x.sub.id !== sub.id);
      // La suivante démarre toute seule (sauf pomodoro en pause ou en repos, et volet de la boîte à l'arrêt)
      const go = next && (live || (auto && mode !== 'pomodoro'));
      setRun(go ? { subId: next.sub.id, taskId: next.task.id, startedAt: Date.now() } : null);
      if (go && st.bloc?.leftMs !== undefined) setBloc({ kind: st.bloc.kind, taskId: st.bloc.taskId, endsAt: Date.now() + st.bloc.leftMs });
      if (!next && st.pomoState) setPomoState(null);
      await writeSubs(task.id, subs);
      // Liste bouclée : la tâche est faite
      if (allDone) await toggleTaskComplete(task.id, dateOf(task));
      setUndo({ task: { ...task, subtasks: before } });
    } finally {
      busyRef.current = false;
      setFilling(null);
    }
  };
  const undoLast = async () => {
    if (!undo) return;
    const t = undo.task;
    resume.current = !current;
    vibrateLight();
    const cur = lists.find(x => x.id === t.id) ?? tasks.find(x => x.id === t.id);
    const curDone = cur ? (cur.recurrence !== 'none' ? (cur.completedDates ?? []).includes(occ) : cur.completed) : false;
    if (curDone && !t.completed) await toggleTaskComplete(t.id, dateOf(t));
    await writeSubs(t.id, t.subtasks);
    setUndo(null);
  };

  const save = async (updates: Map<string, SubTask[]>) => { for (const [id, subs] of updates) await writeSubs(id, subs); };
  const move = (subId: string, where: Where) => {
    vibrateMedium();
    // Nouvel ordre de la vue affichée, puis rangs redistribués sans bousculer les autres listes
    const order = items.filter(x => x.sub.id !== subId);
    const me = items.find(x => x.sub.id === subId);
    if (!me) return;
    order.splice(where === 'now' ? 0 : where === 'next' ? Math.min(1, order.length) : order.length, 0, me);
    void save(reorderUpdates(full, order));
  };
  const remove = (x: QueueItem) => {
    vibrateMedium();
    void writeSubs(x.task.id, x.task.subtasks.filter(s => s.id !== x.sub.id));
    setUndo({ task: x.task });
  };
  // Étapes faites : barrées sous la file ; on peut les décocher
  const doneSteps = useMemo(() => nodes.filter(n => n.done).reverse(), [nodes]);
  const uncheck = async (task: TaskItem, subId: string) => {
    vibrateLight();
    const base = tasks.find(x => x.id === task.id);
    if (!base) return;
    // Sa liste était bouclée : elle revient dans la file
    const closed = base.recurrence !== 'none' ? (base.completedDates ?? []).includes(occ) : base.completed;
    if (closed) await toggleTaskComplete(base.id, dateOf(base));
    const subs = base.recurrence === 'none' ? base.subtasks : base.subtasks.map(x => ({ ...x, completed: isSubtaskDone(base, x.id, occ) }));
    await writeSubs(base.id, subs.map(x => (x.id === subId ? { ...x, completed: false, doneAt: undefined } : x)));
  };
  const commitOrder = () => {
    if (!current) return;
    const subset = [current, ...rest];
    if (subset.map(x => x.sub.id).join() === items.map(x => x.sub.id).join()) return;
    void save(reorderUpdates(full, subset));
  };

  // Ajouter une micro-tâche
  const [draft, setDraft] = useState('');
  const [where, setWhere] = useState<Where>('end');
  const target = lists.find(l => l.id === (active ?? current?.task.id)) ?? lists[0];
  const add = async () => {
    const title = draft.trim();
    if (!title || !target) return;
    vibrateLight();
    const base = active ? full.filter(x => x.task.id === active) : full;
    const sub: SubTask = { id: generateId(), title, completed: false, rank: rankFor(base.length ? base : full, where) };
    await writeSubs(target.id, [...target.subtasks, sub]);
    setDraft('');
  };

  return {
    today, lists, active, items, nodes, current, rest, setRest, commitOrder, mode, running, filling, blocTask, blocOn, bloc, blocLeft, remainingOk,
    blocMinutesLeft: Math.floor((blocEnd - now) / 60000), stepMs, pomo, pomoState, phaseLeft, phaseTotal, undo, session, doneSteps, draft, setDraft, where, setWhere, target,
    setFilter: q.setFilter, startStop, pick, restart, leave, done, undoLast, move, remove, uncheck, add,
  };
}
export type FocusQueue = ReturnType<typeof useFocusQueue>;
