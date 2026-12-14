// Journal du temps réellement travaillé en mode Focus (table Dexie « focusLogs »).
// - Une ligne par session : le temps compté est uniquement celui des phases de travail
//   (respiration, choix de durée et pauses exclus), calculé à partir des horodatages.
// - Résistant aux rechargements : la session en cours est écrite au démarrage, à chaque pause /
//   reprise et toutes les 15 s ; au lancement de l'app, les sessions restées ouvertes sont closes.
// - Le titre de la tâche et le nom de sa catégorie sont figés au moment de la session.
// - Une session de moins de 60 s est supprimée à sa clôture.
// Indépendant des focusSessions des tâches (qui servent aux estimations et aux modèles).
import { create } from 'zustand';
import { db } from './db';
import { generateId } from './dateUtils';
import type { TaskItem } from '@/types';

export type FocusLogStatus = 'running' | 'paused' | 'finished' | 'cancelled' | 'interrupted';

export interface FocusLog {
  id: string;
  taskId: string;
  /** Date de l'occurrence travaillée (AAAA-MM-JJ) */
  occurrenceDate: string;
  /** Titre et catégorie figés au moment de la session */
  taskTitle: string;
  categoryName: string | null;
  plannedMinutes: number;
  /** Début de la première phase de travail (ISO) */
  startedAt: string;
  /** Clôture de la session (ISO), null tant qu'elle est ouverte */
  endedAt: string | null;
  /** Temps réellement travaillé, en secondes, hors pauses */
  activeSeconds: number;
  status: FocusLogStatus;
  /** Début de la phase de travail en cours (ms), null en pause ou après clôture */
  segmentStart: number | null;
  /** Dernier signe de vie de l'app pendant une phase de travail (ms) */
  lastSeenAt: number;
}

export const MIN_LOG_SECONDS = 60;
const keyOf = (taskId: string, date: string) => `${taskId}|${date}`;

/** Temps réel cumulé par tâche / occurrence, pour l'affichage */
export const useFocusTotals = create<{ totals: Record<string, number>; refresh: () => Promise<void> }>(set => ({
  totals: {},
  refresh: async () => {
    const logs = await db.focusLogs.toArray();
    const totals: Record<string, number> = {};
    for (const l of logs) if (l.endedAt) totals[keyOf(l.taskId, l.occurrenceDate)] = (totals[keyOf(l.taskId, l.occurrenceDate)] ?? 0) + l.activeSeconds;
    set({ totals });
  },
}));

export const focusSecondsFor = (totals: Record<string, number>, taskId: string, date: string) =>
  totals[keyOf(taskId.split('__')[0], date)] ?? 0;

/** Démarre une session au début de la phase de travail */
export async function startFocusLog(task: TaskItem, date: string, plannedMinutes: number, categoryName: string | null): Promise<string> {
  const now = Date.now();
  const log: FocusLog = {
    id: generateId(), taskId: task.id.split('__')[0], occurrenceDate: date, taskTitle: task.title, categoryName,
    plannedMinutes, startedAt: new Date(now).toISOString(), endedAt: null, activeSeconds: 0,
    status: 'running', segmentStart: now, lastSeenAt: now,
  };
  await db.focusLogs.add(log);
  return log.id;
}

/** Pause : la phase de travail s'arrête maintenant */
export async function pauseFocusLog(id: string) {
  const l = await db.focusLogs.get(id);
  if (!l || l.endedAt || l.segmentStart === null) return;
  const now = Date.now();
  await db.focusLogs.update(id, { activeSeconds: l.activeSeconds + Math.max(0, (now - l.segmentStart) / 1000), segmentStart: null, status: 'paused', lastSeenAt: now });
}

export async function resumeFocusLog(id: string) {
  const l = await db.focusLogs.get(id);
  if (!l || l.endedAt || l.segmentStart !== null) return;
  const now = Date.now();
  await db.focusLogs.update(id, { segmentStart: now, status: 'running', lastSeenAt: now });
}

/** Signe de vie pendant le travail (sert à clore une session si l'app est fermée) */
export async function heartbeatFocusLog(id: string) {
  await db.focusLogs.update(id, { lastSeenAt: Date.now() });
}

/** Clôt une session ; moins de 60 s de travail → la ligne est supprimée */
export async function closeFocusLog(id: string, status: Exclude<FocusLogStatus, 'running' | 'paused'>, at = Date.now()) {
  const l = await db.focusLogs.get(id);
  if (!l || l.endedAt) return;
  const active = Math.round(l.activeSeconds + (l.segmentStart !== null ? Math.max(0, (at - l.segmentStart) / 1000) : 0));
  if (active < MIN_LOG_SECONDS) await db.focusLogs.delete(id);
  else await db.focusLogs.update(id, { activeSeconds: active, endedAt: new Date(at).toISOString(), segmentStart: null, status });
  await useFocusTotals.getState().refresh();
}

/** Au lancement : les sessions restées ouvertes (app fermée, rechargée) sont closes.
 *  En travail : jusqu'au dernier signe de vie ; en pause : au début de la pause. */
export async function recoverFocusLogs() {
  const open = (await db.focusLogs.toArray()).filter(l => !l.endedAt);
  for (const l of open) await closeFocusLog(l.id, 'interrupted', l.segmentStart !== null ? l.lastSeenAt : Date.now());
  await useFocusTotals.getState().refresh();
}
