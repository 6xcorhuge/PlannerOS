// Une séance PlannerOS : titre, lien avec la routine, et passage à la forme commune (HevyWorkout)
// que lisent déjà le calendrier, la flamme, la montre et les statistiques.
import type { HevyWorkout } from '../hevy';
import { LIBRE, type GymSession, type Mode, type SetLog } from './types';

/** Suit encore sa routine : les mêmes exercices, dans n'importe quel ordre. En ajouter, remplacer ou retirer un la détache */
export function keepsRoutine(planned: string[] | undefined, exos: string[]): boolean {
  return !!planned && planned.length === exos.length && [...planned].sort().join('|') === [...exos].sort().join('|');
}
/** « Ne pas finir un exercice » garde le lien : la séance enregistrée retient donc aussi les exercices sans série cochée */
export const isLinked = (s: GymSession) => keepsRoutine(s.rt?.exos, s.exos.map(e => e.ex));
export const sessionTitle = (s: GymSession) => s.title?.trim() || (isLinked(s) ? s.rt!.name : LIBRE);

const cache = new WeakMap<GymSession, HevyWorkout>();
export function toWorkout(s: GymSession): HevyWorkout {
  const known = cache.get(s);
  if (known) return known;
  const seconds = Math.max(0, (Date.parse(s.end) - Date.parse(s.start)) / 1000);
  const groups = new Map([...new Set(s.exos.flatMap(e => e.ss ?? []))].map((id, i) => [id as string | undefined, i]));
  const w: HevyWorkout = {
    id: `pos-${s.id}`, title: sessionTitle(s), description: s.note ?? null, start_time: s.start, end_time: s.end, updated_at: s.end,
    gym: { type: s.type, routine: isLinked(s) ? s.rt!.id : null },
    exercises: s.exos.filter(e => e.sets.length).map((e, index) => ({
      index, title: e.name, notes: null, exercise_template_id: e.ex, superset_id: groups.get(e.ss) ?? null,
      sets: e.sets.map((x, i) => ({ index: i, type: 'normal', weight_kg: x.kg ?? null, reps: x.reps ?? null, distance_meters: null, duration_seconds: x.s ?? null, rpe: x.rpe ?? null })),
    })),
    ...(s.media?.length ? { media: s.media } : {}),
    // Calories saisies à la main : remplacées par celles de la montre s'il y en a
    ...(s.kcal ? { watch: { type: 'other', distance: null, duration: seconds, movingDuration: null, avgHr: null, maxHr: null, calories: s.kcal, elevationGain: null, avgSpeed: null } } : {}),
  };
  cache.set(s, w);
  return w;
}
export const sessionIdOf = (workoutId: string) => (workoutId.startsWith('pos-') ? workoutId.slice(4) : null);

/** Une série a ce qu'il faut pour être cochée : des répétitions, ou un temps */
export const isComplete = (mode: Mode, s: SetLog) => (mode === 'reps' ? (s.reps ?? 0) > 0 : (s.s ?? 0) > 0);
