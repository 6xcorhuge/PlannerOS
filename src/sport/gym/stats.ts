// Carnet › Statistiques : répartition entre les zones par période, et ligne de chaque exercice.
import { addDays, parseISO } from 'date-fns';
import { toLocalDateStr } from '@/lib/dateUtils';
import { durationMin, workoutDate, type HevyWorkout } from '../hevy';
import { inferType } from '../plan';
import type { ExerciseInfo } from '../progress';
import { bestSet, logOf, totals, workSets, zonePoints, type ExoOf, type Points, type Totals } from './calc';
import { isGymType, ZONES, type SetLog } from './types';

export const PERIODS = [['7', '7 jours'], ['30', '30 jours'], ['90', '3 mois'], ['365', 'Année']] as const;
export type Period = (typeof PERIODS)[number][0];
export const PERIOD_TEXT: Record<Period, [string, string]> = {
  7: ['7 derniers jours', '7 jours d’avant'], 30: ['30 derniers jours', '30 jours d’avant'], 90: ['3 derniers mois', '3 mois d’avant'], 365: ['12 derniers mois', '12 mois d’avant'],
};
/** Séance de musculation : avec des exercices, ou du type Salle / Street workout (ajoutée sans ses séries) */
export const isStrength = (w: HevyWorkout) => w.exercises.length > 0 || isGymType(inferType(w));

export interface Slice { points: Points; sessions: number; minutes: number; totals: Totals }
/** Une période (jours, aujourd'hui compris) et la même durée juste avant */
export function balance(workouts: HevyWorkout[], exoOf: ExoOf, period: Period, today: string): { now: Slice; before: Slice } {
  const n = Number(period), back = (d: number) => toLocalDateStr(addDays(parseISO(today), -d));
  const slice = (from: string, to: string): Slice => {
    const list = workouts.filter(w => { const d = workoutDate(w); return d >= from && d <= to && isStrength(w); });
    return {
      points: zonePoints(list, exoOf), sessions: list.length, minutes: list.reduce((a, w) => a + durationMin(w), 0),
      totals: totals(list.flatMap(w => w.exercises.flatMap(workSets)).map(logOf)),
    };
  };
  return { now: slice(back(n - 1), today), before: slice(back(2 * n - 1), back(n)) };
}
/** La zone la plus travaillée des deux périodes touche le bord ; les autres sont à l'échelle */
export const scaleOf = (...p: Points[]) => Math.max(0, ...p.flatMap(x => ZONES.map(z => x[z])));

export interface ExoLine { key: string; info: ExerciseInfo | null; fav: boolean }
/** Favoris d'abord (même jamais faits), puis du plus récent au plus ancien */
export function exoLines(all: ExerciseInfo[], favs: Set<string>): ExoLine[] {
  const last = (e: ExerciseInfo | null) => e?.points[e.points.length - 1]?.start ?? '';
  const known = new Set(all.map(e => e.key));
  return [...all.map((info): ExoLine => ({ key: info.key, info, fav: favs.has(info.key) })), ...[...favs].filter(k => !known.has(k)).map((key): ExoLine => ({ key, info: null, fav: true }))]
    .sort((a, b) => Number(b.fav) - Number(a.fav) || last(b.info).localeCompare(last(a.info)));
}
/** Meilleure série de la dernière séance de cet exercice */
export function lastBest(info: ExerciseInfo, byId: Map<string, HevyWorkout>): SetLog | null {
  const w = byId.get(info.points[info.points.length - 1]?.workoutId ?? '');
  return w ? bestSet(w.exercises.filter(e => (e.exercise_template_id || e.title) === info.key).flatMap(workSets).map(logOf)) : null;
}
