// Tuiles « coup d'œil » de l'onglet Sport (les 3 de base + celles qu'on ajoute)
import { parseISO } from 'date-fns';
import { formatMinutes, workoutDate, workoutStats, type HevyWorkout } from './hevy';
import { flameRecord } from './plan';

export interface GlanceCtx { week: HevyWorkout[]; all: HevyWorkout[]; plannedCount: number; today: string }
export interface GlanceTile { id: string; label: string; value: (c: GlanceCtx) => string }

const sum = (list: HevyWorkout[], f: (s: ReturnType<typeof workoutStats>) => number) =>
  list.reduce((acc, w) => acc + f(workoutStats(w)), 0);

export const GLANCE_TILES: GlanceTile[] = [
  { id: 'reps', label: 'Répétitions', value: c => String(sum(c.week, s => s.reps)) },
  { id: 'volume', label: 'Volume', value: c => `${sum(c.week, s => s.volume).toLocaleString('fr-FR')} kg` },
  { id: 'sets', label: 'Séries', value: c => String(sum(c.week, s => s.sets)) },
  { id: 'distance', label: 'Distance', value: c => `${(Math.round(sum(c.week, s => s.km) * 10) / 10).toLocaleString('fr-FR')} km` },
  { id: 'exercises', label: 'Exercices', value: c => String(new Set(c.week.flatMap(w => w.exercises.map(e => e.exercise_template_id))).size) },
  { id: 'avgDuration', label: 'Durée moy.', value: c => c.week.length ? formatMinutes(Math.round(sum(c.week, s => s.minutes) / c.week.length)) : '—' },
  { id: 'month', label: 'Séances du mois', value: c => String(c.all.filter(w => workoutDate(w).startsWith(c.today.slice(0, 7))).length) },
  { id: 'total', label: 'Séances au total', value: c => String(c.all.length) },
  { id: 'bestFlame', label: 'Record flamme', value: c => `${flameRecord(c.all)} sem.` },
  { id: 'lastSession', label: 'Dernière séance', value: c => {
    const last = c.all[0];
    if (!last) return '—';
    const days = Math.round((parseISO(c.today).getTime() - parseISO(workoutDate(last)).getTime()) / 86_400_000);
    return days <= 0 ? 'Auj.' : days === 1 ? 'Hier' : `${days} j`;
  } },
];

export const tileById = (id: string) => GLANCE_TILES.find(t => t.id === id);
