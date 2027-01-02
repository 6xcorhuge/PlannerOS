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

/** Une séance copiée de Hevy garde son identifiant : ses jours rattrapés, ses regroupements et sa tâche restent les bons */
export const workoutIdOf = (s: Pick<GymSession, 'id' | 'from'>) => s.from?.id ?? `pos-${s.id}`;

const cache = new WeakMap<GymSession, HevyWorkout>();
export function toWorkout(s: GymSession): HevyWorkout {
  const known = cache.get(s);
  if (known) return known;
  const seconds = Math.max(0, (Date.parse(s.end) - Date.parse(s.start)) / 1000);
  const groups = new Map([...new Set(s.exos.flatMap(e => e.ss ?? []))].map((id, i) => [id as string | undefined, i]));
  const w: HevyWorkout = {
    id: workoutIdOf(s), title: sessionTitle(s), description: s.note ?? null, start_time: s.start, end_time: s.end, updated_at: s.end,
    gym: { type: s.type, routine: isLinked(s) ? s.rt!.id : null, sid: s.id, ...(s.from?.as ? { as: s.from.as } : {}) },
    exercises: s.exos.filter(e => e.sets.length).map((e, index) => ({
      index, title: e.name, notes: e.note ?? null, ...(e.hv ? { hv: e.hv } : {}), exercise_template_id: e.ex, superset_id: groups.get(e.ss) ?? null,
      sets: e.sets.map((x, i) => ({ index: i, type: x.t ?? 'normal', weight_kg: x.kg ?? null, reps: x.reps ?? null, distance_meters: x.m ?? null, duration_seconds: x.s ?? null, rpe: x.rpe ?? null })),
    })),
    ...(s.media?.length ? { media: s.media } : {}),
    // Calories saisies à la main : remplacées par celles de la montre s'il y en a
    ...(s.kcal ? { watch: { type: 'other', distance: null, duration: seconds, movingDuration: null, avgHr: null, maxHr: null, calories: s.kcal, elevationGain: null, avgSpeed: null } } : {}),
  };
  cache.set(s, w);
  return w;
}

/** Une série a ce qu'il faut pour être cochée : des répétitions, ou un temps */
export const isComplete = (mode: Mode, s: SetLog) => (mode === 'reps' ? (s.reps ?? 0) > 0 : (s.s ?? 0) > 0);
