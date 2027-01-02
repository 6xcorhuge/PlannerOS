// Une séance Hevy lue avec les exercices de PlannerOS : « Pull Up » et « Tractions » ne font qu'un, même si Hevy reste relié.
// Léger exprès (pas de catalogue) : les liens portent déjà le nom français.
import type { HevyTemplate, HevyWorkout } from './hevy';

/** hv:<identifiant Hevy> → exercice de PlannerOS. title : nom chez Hevy */
export interface HevyLink { ex: string; name: string; title: string }
export type HevyLinks = Record<string, HevyLink>;

export const isHevy = (w: HevyWorkout) => !w.garmin && !w.manual && !w.gym && !w.members;
/** Hevy note l'assistance en kilos positifs, dans un exercice à part ; ici elle est négative */
const assisted = (title: string, t: HevyTemplate | undefined) => /assist/.test(t?.type ?? '') || /\(assisted\)/i.test(title);

const cache = new WeakMap<HevyWorkout, { links: HevyLinks; templates: Record<string, HevyTemplate>; out: HevyWorkout }>();
export function readHevy(w: HevyWorkout, links: HevyLinks, templates: Record<string, HevyTemplate>): HevyWorkout {
  if (!isHevy(w) || !w.exercises.length) return w;
  const had = cache.get(w);
  if (had && had.links === links && had.templates === templates) return had.out;
  const out = {
    ...w,
    exercises: w.exercises.map(e => {
      const id = e.exercise_template_id, to = links[id];
      const sets = assisted(e.title, templates[id]) ? e.sets.map(s => (s.weight_kg ? { ...s, weight_kg: -Math.abs(s.weight_kg) } : s)) : e.sets;
      return to ? { ...e, exercise_template_id: to.ex, title: to.name, sets, hv: id } : sets === e.sets ? e : { ...e, sets };
    }),
  };
  cache.set(w, { links, templates, out });
  return out;
}
