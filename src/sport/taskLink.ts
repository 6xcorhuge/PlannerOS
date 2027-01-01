// Séance faite → tâche de l'agenda cochée toute seule (une seule fois), et l'inverse quand la séance est supprimée.
import { useAppStore } from '@/store/useAppStore';
import { getTasksForDate } from '@/lib/dateUtils';
import type { TaskItem } from '@/types';

const LINKED_KEY = 'planneros:hevy:linked';
export function readLinked(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(LINKED_KEY) ?? '{}'); } catch { return {}; }
}
export const writeLinked = (linked: Record<string, string>) => localStorage.setItem(LINKED_KEY, JSON.stringify(linked));

export const isDone = (t: TaskItem, date: string) =>
  t.recurrence !== 'none' ? (t.completedDates ?? []).includes(date) : t.completed;

/** Décoche la tâche qu'une séance avait cochée. Rend de quoi annuler */
export function unlinkTask(workoutId: string, date: string): () => void {
  const linked = readLinked(), entry = linked[workoutId];
  delete linked[workoutId];
  writeLinked(linked);
  const app = useAppStore.getState();
  const day = getTasksForDate(app.tasks, date);
  // Cochée par un autre appareil : pas notée ici, mais la tâche garde la trace d'une coche automatique
  const t = day.find(x => `${x.id}@${date}` === entry) ?? day.find(x => (x.sportAutoDates ?? []).includes(date));
  if (!t || !isDone(t, date)) return () => { if (entry) writeLinked({ ...readLinked(), [workoutId]: entry }); };
  void app.toggleTaskComplete(t.id, date);
  return () => {
    writeLinked({ ...readLinked(), [workoutId]: `${t.id}@${date}` });
    const again = getTasksForDate(useAppStore.getState().tasks, date).find(x => x.id === t.id);
    if (again && !isDone(again, date)) void useAppStore.getState().toggleTaskComplete(t.id, date);
  };
}
