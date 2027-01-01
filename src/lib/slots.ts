// Où remettre une tâche : premières places libres assez longues, jamais dans le passé (8 h – 23 h).
import { addDays } from 'date-fns';
import type { TaskItem } from '@/types';
import { getTasksForDate, minutesToTime, timeToMinutes, toLocalDateStr } from './dateUtils';

export interface Slot { date: string; time: string }
const DAY_START = 8 * 60, DAY_END = 23 * 60;

const dayTasks = (all: TaskItem[], date: string, except: string) =>
  getTasksForDate(all, date).filter(t => t.startTime && !t.isAllDay && !t.completed && t.id.split('__')[0] !== except);

/** Première heure libre du jour à partir de `from` (minutes), ou null */
function fit(all: TaskItem[], date: string, from: number, duration: number, except: string): number | null {
  const busy = dayTasks(all, date, except).map(t => [timeToMinutes(t.startTime!), timeToMinutes(t.startTime!) + t.durationMinutes]).sort((a, b) => a[0] - b[0]);
  let at = Math.max(DAY_START, Math.ceil(from / 5) * 5);
  for (const [s, e] of busy) if (s < at + duration && e > at) at = Math.ceil(e / 5) * 5;
  return at + duration <= DAY_END ? at : null;
}

/** Trois propositions différentes : dès que possible, plus tard aujourd'hui, puis les jours suivants */
export function suggestSlots(all: TaskItem[], task: TaskItem, now: Date): Slot[] {
  const len = Math.min(task.durationMinutes || 30, DAY_END - DAY_START), out: Slot[] = [];
  const add = (offset: number, from: number) => {
    const date = toLocalDateStr(addDays(now, offset)), at = fit(all, date, from, len, task.id);
    if (at === null) return null;
    const time = minutesToTime(at);
    if (out.length < 3 && !out.some(s => s.date === date && s.time === time)) out.push({ date, time });
    return at;
  };
  const first = add(0, Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 15) * 15);
  if (first !== null) add(0, Math.max(18 * 60, first + 60));
  for (let d = 1; d < 21 && out.length < 3; d++) add(d, 9 * 60);
  return out;
}

/** Tâche déjà prévue à ce moment (information, ça n'empêche rien) */
export function clashAt(all: TaskItem[], task: TaskItem, slot: Slot): TaskItem | undefined {
  const s = timeToMinutes(slot.time), e = s + (task.durationMinutes || 30);
  return dayTasks(all, slot.date, task.id).find(t => !t.anchor && timeToMinutes(t.startTime!) < e && timeToMinutes(t.startTime!) + t.durationMinutes > s);
}
