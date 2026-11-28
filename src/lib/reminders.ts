// Calcul des rappels à partir des alertes des tâches (partagé entre les
// rappels dans l'app et la synchronisation vers le serveur de notifications push)
import { addDays } from 'date-fns';
import type { TaskItem } from '@/types';
import { getTasksForDate, toLocalDateStr, timeToMinutes, minutesToTime } from './dateUtils';

export interface Reminder {
  id: string; // `${tâche}|${date}|${minutes avant}` : stable, sert aussi de tag de notification
  taskId: string;
  fireAt: number; // timestamp ms (absolu, donc indépendant du fuseau)
  title: string;
  body: string;
}

function baseId(id: string): string {
  return id.includes('__') ? id.split('__')[0] : id;
}

function reminderBody(task: TaskItem, offset: number): string {
  const start = task.startTime!;
  const end = minutesToTime(timeToMinutes(start) + task.durationMinutes);
  if (offset === 0) return `C'est l'heure ! ${start} – ${end}`;
  const delay = offset >= 60 && offset % 60 === 0 ? `${offset / 60} h` : `${offset} min`;
  return `Dans ${delay} · ${start} – ${end}`;
}

/**
 * Liste les rappels dont l'heure de déclenchement est dans [fromMs, toMs].
 * Ignore les tâches terminées, sans horaire ou « toute la journée ».
 */
export function computeReminders(tasks: TaskItem[], fromMs: number, toMs: number): Reminder[] {
  const reminders: Reminder[] = [];
  // Une alerte peut précéder la tâche (jusqu'à 1 h) : on inclut le lendemain
  const firstDay = new Date(fromMs);
  firstDay.setHours(0, 0, 0, 0);
  const days = Math.ceil((toMs - firstDay.getTime()) / 86_400_000) + 1;

  for (let i = 0; i <= days; i++) {
    const day = addDays(firstDay, i);
    const dateStr = toLocalDateStr(day);

    for (const task of getTasksForDate(tasks, dateStr)) {
      if (!task.startTime || task.isAllDay || task.completed) continue;
      if (!task.alerts?.length) continue;

      const [h, m] = task.startTime.split(':').map(Number);
      const start = new Date(day);
      start.setHours(h ?? 0, m ?? 0, 0, 0);

      for (const offset of new Set(task.alerts)) {
        const fireAt = start.getTime() - offset * 60_000;
        if (fireAt < fromMs || fireAt > toMs) continue;
        reminders.push({
          id: `${baseId(task.id)}|${dateStr}|${offset}`,
          taskId: baseId(task.id),
          fireAt,
          title: task.title,
          body: reminderBody(task, offset),
        });
      }
    }
  }

  return reminders.sort((a, b) => a.fireAt - b.fireAt);
}
