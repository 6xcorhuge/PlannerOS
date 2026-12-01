// Séances Hevy : appels au serveur PlannerOS (qui détient la clé Hevy),
// statistiques et lien avec l'agenda.
import { toLocalDateStr } from '@/lib/dateUtils';
import type { TaskItem } from '@/types';

export interface HevySet {
  index: number; type: string; weight_kg: number | null; reps: number | null;
  distance_meters: number | null; duration_seconds: number | null; rpe: number | null;
}
export interface HevyExercise { index: number; title: string; notes: string | null; exercise_template_id: string; superset_id?: number | null; sets: HevySet[] }
export interface HevyTemplate { primary: string | null; secondary: string[] }
export interface HevyWorkout {
  id: string; title: string; description: string | null;
  start_time: string; end_time: string; updated_at: string; exercises: HevyExercise[];
  /** Activité venue de Garmin (course, vélo…) : résumé sans exercices */
  garmin?: GarminSummary;
}
export interface GarminSummary {
  type: string; distance: number | null; duration: number; movingDuration: number | null;
  avgHr: number | null; maxHr: number | null; calories: number | null; elevationGain: number | null; avgSpeed: number | null;
}

export type HevyAction = 'status' | 'connect' | 'disconnect' | 'pull' | 'plan' | 'plan-save' | 'garmin-connect' | 'garmin-disconnect';

export async function callHevy(code: string, action: HevyAction, apiKey?: string, plan?: unknown) {
  const res = await fetch('/api/hevy/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, action, apiKey, plan }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string; connected?: boolean; count?: number; userName?: string | null;
    webhook?: boolean; workouts?: HevyWorkout[]; connectedAt?: number; changed?: number;
    templates?: Record<string, HevyTemplate>; plan?: unknown; garmin?: boolean;
  };
  if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
  return data;
}

// ---------- Statistiques ----------
export const workoutDate = (w: HevyWorkout) => toLocalDateStr(new Date(w.start_time));
export const durationMin = (w: HevyWorkout) =>
  Math.max(0, Math.round((new Date(w.end_time).getTime() - new Date(w.start_time).getTime()) / 60000));

const workSets = (e: HevyExercise) => e.sets.filter(s => s.type !== 'warmup');

export function workoutStats(w: HevyWorkout) {
  let sets = 0, reps = 0, volume = 0, meters = 0;
  for (const e of w.exercises) for (const s of workSets(e)) {
    sets++;
    reps += s.reps ?? 0;
    volume += (s.weight_kg ?? 0) * (s.reps ?? 0);
    meters += s.distance_meters ?? 0;
  }
  meters += w.garmin?.distance ?? 0;
  return { sets, reps, volume: Math.round(volume), km: Math.round(meters / 100) / 10, minutes: durationMin(w), exercises: w.exercises.length };
}

export function formatMinutes(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** Meilleure série (réps) et charge max par exercice */
export function personalRecords(workouts: HevyWorkout[]) {
  const map = new Map<string, { title: string; bestReps: number; bestWeight: number; lastDate: string; sessions: number }>();
  for (const w of workouts) for (const e of w.exercises) {
    const r = map.get(e.exercise_template_id) ?? { title: e.title, bestReps: 0, bestWeight: 0, lastDate: '', sessions: 0 };
    r.sessions++;
    for (const s of workSets(e)) {
      r.bestReps = Math.max(r.bestReps, s.reps ?? 0);
      r.bestWeight = Math.max(r.bestWeight, s.weight_kg ?? 0);
    }
    if (workoutDate(w) > r.lastDate) r.lastDate = workoutDate(w);
    map.set(e.exercise_template_id, r);
  }
  return [...map.values()].sort((a, b) => b.sessions - a.sessions);
}

// ---------- Lien avec l'agenda ----------
const SPORT_WORDS = /(sport|workout|s[ée]ance|muscu|street|entra[iî]nement|gym|fitness|course|running|footing|\brun\b|pompes|tractions|renfo|hevy)/i;
const SPORT_ICONS = new Set(['Dumbbell', 'Bike', 'Footprints', 'HeartPulse', 'Waves', 'PersonStanding', 'MountainSnow', 'Volleyball']);

export function isSportTask(t: TaskItem): boolean {
  return !!t.sportFor || SPORT_WORDS.test(t.title) || SPORT_ICONS.has(t.icon);
}
