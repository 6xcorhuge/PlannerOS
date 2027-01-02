// Calculs de la musculation : volume, médailles, répartition entre les zones, meilleures séries. Aucune donnée enregistrée ici.
import { workoutDate, type HevyExercise, type HevySet, type HevyWorkout } from '../hevy';
import { dayValue } from './measures';
import { ZONES, type Exo, type Mode, type SetLog, type Zone } from './types';

/** Retrouve un exercice (catalogue, sur mesure, Hevy) d'après son identifiant */
export type ExoOf = (id: string, title: string) => Exo;

export const logOf = (s: HevySet): SetLog => ({ kg: s.weight_kg ?? undefined, reps: s.reps ?? undefined, s: s.duration_seconds ?? undefined, rpe: s.rpe ?? undefined, ...(s.distance_meters ? { m: s.distance_meters } : {}) });
export const workSets = (e: HevyExercise) => e.sets.filter(s => s.type !== 'warmup');

// ---------- Textes ----------
const NB = '\u00a0';
/** 77.5 → « 77,5 », −20 → « − 20 » */
export const num = (v: number) => `${v < 0 ? `−${NB}` : ''}${(Math.round(Math.abs(v) * 100) / 100).toLocaleString('fr-FR')}`;
export const kgText = (v: number) => `${num(v)}${NB}kg`;
/** 65 → « 1:05 » */
export const clock = (sec: number) => { const t = Math.max(0, Math.round(sec)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`; };
/** 150 → « 2 min 30 » */
export const restText = (sec: number) => { const m = Math.floor(sec / 60), s = sec % 60; return !m ? `${s}${NB}s` : s ? `${m}${NB}min${NB}${String(s).padStart(2, '0')}` : `${m}${NB}min`; };
export const plural = (n: number, word: string) => `${n.toLocaleString('fr-FR')} ${word}${n > 1 ? 's' : ''}`;

/** Une série en toutes lettres. Sans kilos : « 8 × PDC » (poids du corps) */
export function setText(s: SetLog, body = false): string {
  const load = !s.kg ? '' : s.kg < 0 ? `Assistance ${num(-s.kg)}${NB}kg` : `${body ? 'Lest ' : ''}${kgText(s.kg)}`;
  if (!s.reps && s.m) return [load, s.m >= 1000 ? `${num(s.m / 1000)}${NB}km` : `${num(s.m)}${NB}m`, s.s ? clock(s.s) : ''].filter(Boolean).join(' · ');
  if (s.reps === undefined && s.s !== undefined) return load ? `${load} · ${clock(s.s)}` : clock(s.s);
  return load ? `${load} × ${s.reps ?? 0}` : `${s.reps ?? 0} × PDC`;
}
/** Colonne « Avant », au plus court */
export function shortText(s: SetLog): string {
  const kg = s.kg ? num(s.kg) : '';
  if (s.reps === undefined && s.s !== undefined) return kg ? `${kg} · ${clock(s.s)}` : clock(s.s);
  return kg ? `${kg} × ${s.reps ?? 0}` : `${s.reps ?? 0} × PDC`;
}

// ---------- Volume ----------
export interface Totals { sets: number; reps: number; volume: number }
/** Kilos notés × répétitions. Sans kilos ou avec une assistance : 0, jamais négatif. Rien n'est doublé (haltères, un côté) */
export const volumeOf = (s: SetLog) => Math.max(0, s.kg ?? 0) * (s.reps ?? 0);
export function totals(sets: SetLog[]): Totals {
  return sets.reduce<Totals>((a, s) => ({ sets: a.sets + 1, reps: a.reps + (s.reps ?? 0), volume: a.volume + volumeOf(s) }), { sets: 0, reps: 0, volume: 0 });
}
/** « 5 429 kg », ou « 108 × PDC » pour une séance sans kilos */
export const volumeText = (t: Pick<Totals, 'reps' | 'volume'>) =>
  t.volume > 0 || !t.reps ? `${Math.round(t.volume).toLocaleString('fr-FR')}${NB}kg` : `${t.reps}${NB}×${NB}PDC`;

// ---------- Poids de la personne ----------
/** [jour, kilos], du plus ancien au plus récent */
export type WeightSeries = [string, number][];
/** Mesures et Garmin réunis ; le même jour, ce que la personne a noté gagne */
export function weightSeries(measures: [string, Record<string, number>][], health: Record<string, { weightKg?: number }>): WeightSeries {
  const days = new Map<string, number>();
  for (const [d, h] of Object.entries(health)) if (h.weightKg) days.set(d, h.weightKg);
  for (const [d, m] of measures) { const kg = dayValue(m, 'poids'); if (kg) days.set(d, kg); }
  return [...days].sort((a, b) => a[0].localeCompare(b[0]));
}
/** Dernier poids connu à cette date ; à défaut, le premier noté ensuite */
export function weightAt(series: WeightSeries, date: string): number | null {
  let found: number | null = null;
  for (const [d, kg] of series) { if (d > date) return found ?? kg; found = kg; }
  return found;
}

// ---------- Médailles ----------
/** Au moins aussi bien partout (kilos et répétitions, ou kilos et temps) */
const covers = (a: SetLog, b: SetLog, by: 'reps' | 's') => (a.kg ?? 0) >= (b.kg ?? 0) && (a[by] ?? 0) >= (b[by] ?? 0);
const same = (a: SetLog, b: SetLog, by: 'reps' | 's') => (a.kg ?? 0) === (b.kg ?? 0) && (a[by] ?? 0) === (b[by] ?? 0);

/**
 * La série de cette séance qui dépasse le record d'avant (rang, ou null). Une seule par exercice et par séance.
 * - on porte tout son poids (tractions, dips…) : (poids de la personne + kilos) × répétitions. Sans poids connu : rien ;
 * - avec une charge : kilos × répétitions ;
 * - sans kilos ou avec une assistance (on ne porte qu'une part inconnue de son poids), au temps : mieux sur l'un
 *   sans être moins bien sur l'autre ;
 * - première fois : rien à comparer.
 */
export function medalOf(exo: Pick<Exo, 'mode' | 'body'>, before: SetLog[], sets: SetLog[], weight: number | null): number | null {
  const by = exo.mode === 'reps' ? 'reps' : 's';
  const done = (s: SetLog) => (s[by] ?? 0) > 0;
  const past = before.filter(done);
  if (!past.length) return null;
  let value: ((s: SetLog) => number) | null = null;
  if (exo.mode === 'reps' && exo.body) {
    if (weight === null) return null;
    value = s => (weight + (s.kg ?? 0)) * s.reps!;
  } else if (exo.mode === 'reps' && [...past, ...sets.filter(done)].every(s => (s.kg ?? 0) > 0)) value = s => s.kg! * s.reps!;

  let best: number | null = null;
  if (value) {
    let top = Math.max(...past.map(value));
    sets.forEach((s, i) => { if (done(s) && value!(s) > top + 1e-9) { top = value!(s); best = i; } });
    return best;
  }
  sets.forEach((s, i) => {
    if (!done(s) || past.some(p => covers(p, s, by)) || !past.some(p => covers(s, p, by))) return;
    if (best === null || (covers(s, sets[best], by) && !same(s, sets[best], by))) best = i;
  });
  return best;
}

/** Toutes les médailles : « séance|rang de l'exercice|rang de la série » */
export function allMedals(workouts: HevyWorkout[], exoOf: ExoOf, weights: WeightSeries): Set<string> {
  const out = new Set<string>();
  const past = new Map<string, SetLog[]>();
  for (const w of [...workouts].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    const today = new Map<string, { sets: SetLog[]; at: string[]; exo: Exo }>();
    w.exercises.forEach((e, ei) => {
      const id = e.exercise_template_id || e.title, cur = today.get(id) ?? { sets: [], at: [], exo: exoOf(id, e.title) };
      e.sets.forEach((s, si) => { if (s.type !== 'warmup') { cur.sets.push(logOf(s)); cur.at.push(`${w.id}|${ei}|${si}`); } });
      today.set(id, cur);
    });
    for (const [id, { sets, at, exo }] of today) {
      const before = past.get(id) ?? [];
      const i = medalOf(exo, before, sets, exo.body ? weightAt(weights, workoutDate(w)) : null);
      if (i !== null) out.add(at[i]);
      past.set(id, [...before, ...sets]);
    }
  }
  return out;
}

// ---------- Toile ----------
export type Points = Record<Zone, number>;
const empty = (): Points => Object.fromEntries(ZONES.map(z => [z, 0])) as Points;
/** 1 point par série pour la zone principale, un tiers pour chaque autre zone. « Corps entier » : un tiers partout où il passe */
export function addPoints(p: Points, exo: Pick<Exo, 'zone' | 'others'>, sets: number) {
  if (exo.zone) p[exo.zone] += sets;
  for (const z of exo.zone || exo.others.length ? exo.others : ZONES) p[z] += sets / 3;
}
export function zonePoints(workouts: HevyWorkout[], exoOf: ExoOf): Points {
  const p = empty();
  for (const w of workouts) for (const e of w.exercises) addPoints(p, exoOf(e.exercise_template_id || e.title, e.title), workSets(e).length);
  return p;
}
/** Parts en %, de la plus grande à la plus petite ; les arrondis tombent juste sur 100 */
export function split(p: Points): { zone: Zone; pct: number }[] {
  const total = ZONES.reduce((a, z) => a + p[z], 0);
  if (!total) return [];
  const rows = ZONES.filter(z => p[z] > 0).map(zone => { const raw = (p[zone] / total) * 100; return { zone, pct: Math.floor(raw), rest: raw % 1 }; });
  let left = 100 - rows.reduce((a, r) => a + r.pct, 0);
  for (const r of [...rows].sort((a, b) => b.rest - a.rest)) if (left-- > 0) r.pct++;
  return rows.sort((a, b) => b.pct - a.pct).map(({ zone, pct }) => ({ zone, pct }));
}

// ---------- Séries d'avant ----------
/** La plus lourde, puis la plus longue en répétitions (ou en temps) */
export function bestSet(sets: SetLog[]): SetLog | null {
  return sets.reduce<SetLog | null>((b, s) => {
    if (!b) return s;
    const d = (s.kg ?? 0) - (b.kg ?? 0) || (s.reps ?? 0) - (b.reps ?? 0) || (s.s ?? 0) - (b.s ?? 0);
    return d > 0 ? s : b;
  }, null);
}
/** Séries de la dernière séance de cet exercice avant ce moment (colonne « Avant ») */
export function previousSets(workouts: HevyWorkout[], ex: string, before: string, skip?: string): SetLog[] {
  let found: HevyWorkout | null = null;
  for (const w of workouts) {
    if (w.id === skip || w.start_time >= before || (found && w.start_time <= found.start_time)) continue;
    if (w.exercises.some(e => e.exercise_template_id === ex && workSets(e).length)) found = w;
  }
  return found ? found.exercises.filter(e => e.exercise_template_id === ex).flatMap(workSets).map(logOf) : [];
}

/** Ce qu'une série affiche en gris : les kilos tapés plus haut dans la séance, sinon ceux de la fois d'avant */
export function suggestion(rows: SetLog[], i: number, prev: SetLog[], mode: Mode): SetLog {
  const p = prev[i], above = rows.slice(0, i).reverse();
  const last = above.find(r => r.kg !== undefined)?.kg ?? (p ?? prev[prev.length - 1])?.kg;
  const out: SetLog = {};
  if (mode !== 'time' && last !== undefined) out.kg = last;
  if (mode === 'reps') { const r = p?.reps ?? above.find(x => x.reps !== undefined)?.reps ?? prev[prev.length - 1]?.reps; if (r !== undefined) out.reps = r; }
  else { const s = p?.s ?? above.find(x => x.s !== undefined)?.s ?? prev[prev.length - 1]?.s; if (s !== undefined) out.s = s; }
  return out;
}
