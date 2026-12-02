// Planning d'entraînement : jours prévus, état de chaque jour, séances de la semaine,
// questions « cette séance remplace-t-elle la séance manquée ? », flamme.
import { addDays, parseISO, startOfWeek } from 'date-fns';
import { getTasksForDate, toLocalDateStr } from '@/lib/dateUtils';
import type { TaskItem } from '@/types';
import { isSportTask, workoutDate, type HevyWorkout } from './hevy';
import type { SportType } from './icons';

export interface SportPlan {
  /** Jour de la semaine (0 = dimanche … 6 = samedi) → type de séance */
  days: Record<string, SportType>;
  /** Date de mise en place du planning (les jours d'avant ne comptent pas) */
  since: string;
  /** Séance faite un jour non prévu → date de la séance prévue qu'elle remplace (null = séance en plus) */
  matches: Record<string, string | null>;
  /** Tuiles « Voir plus », dans l'ordre */
  glance: string[];
  /** Version des tuiles par défaut déjà ajoutées */
  glanceV?: number;
  /** Activités regroupées en une seule */
  groups?: Record<string, WorkoutGroup>;
  /** Regroupements proposés puis refusés */
  groupNo?: string[];
  updatedAt: number;
}

export interface WorkoutGroup { title: string; members: string[]; createdAt: number }

export const DEFAULT_GLANCE = ['sessionsWeek', 'durationWeek', 'runKmWeek', 'setsWeek', 'sleepAvg'];
export const emptyPlan = (): SportPlan => ({ days: {}, since: toLocalDateStr(), matches: {}, glance: [...DEFAULT_GLANCE], glanceV: 3, updatedAt: 0 });

export type DayState = 'done' | 'planned' | 'missed' | 'moved' | 'none';

export interface Session {
  key: string;
  /** Séance prévue (date du planning) ou séance faite en plus */
  kind: 'planned' | 'extra';
  plannedDate: string | null;
  type: SportType;
  workout: HevyWorkout | null;
  /** Tâche de l'agenda qui planifie cette séance */
  task: TaskItem | null;
  state: 'done' | 'todo' | 'missed';
  /** Date affichée pour trier */
  sortDate: string;
}

export const weekDates = (weekStart: Date) => Array.from({ length: 7 }, (_, i) => toLocalDateStr(addDays(weekStart, i)));
export const mondayOf = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });

/** Le planning compte depuis le lundi de la semaine où il a été créé */
const sinceCache = new Map<string, string>();
export function planStart(plan: SportPlan) {
  let v = sinceCache.get(plan.since);
  if (!v) { v = toLocalDateStr(mondayOf(parseISO(plan.since))); sinceCache.set(plan.since, v); }
  return v;
}

export function isPlannedDate(plan: SportPlan, date: string) {
  return date >= planStart(plan) && !!plan.days[String(parseISO(date).getDay())];
}

/** Tâche de l'agenda liée à une séance prévue : planifiée exprès, sinon tâche sport de ce jour */
export function taskForPlanned(tasks: TaskItem[], date: string): TaskItem | null {
  const linked = tasks
    .filter(t => t.sportFor === date && t.date)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
  if (linked) return linked;
  return getTasksForDate(tasks, date).find(isSportTask) ?? null;
}

/** Quelle séance faite couvre chaque date prévue */
export function assignWorkouts(plan: SportPlan, workouts: HevyWorkout[]) {
  const byPlanned = new Map<string, HevyWorkout>();
  const used = new Set<string>();
  const sorted = [...workouts].sort((a, b) => a.start_time.localeCompare(b.start_time));
  for (const w of sorted) {
    const d = workoutDate(w);
    if (isPlannedDate(plan, d) && !byPlanned.has(d)) { byPlanned.set(d, w); used.add(w.id); }
  }
  for (const w of sorted) {
    const target = plan.matches[w.id];
    if (!used.has(w.id) && target && !byPlanned.has(target)) { byPlanned.set(target, w); used.add(w.id); }
  }
  return { byPlanned, used };
}

export function dayStates(plan: SportPlan, workouts: HevyWorkout[], dates: string[], today: string) {
  const { byPlanned } = assignWorkouts(plan, workouts);
  const workoutDays = new Set(workouts.map(workoutDate));
  const out: Record<string, DayState> = {};
  for (const d of dates) {
    if (workoutDays.has(d)) out[d] = 'done';
    else if (!isPlannedDate(plan, d)) out[d] = 'none';
    else if (byPlanned.has(d)) out[d] = 'moved';
    else out[d] = d < today ? 'missed' : 'planned';
  }
  return out;
}

const GARMIN_TYPES: [RegExp, SportType][] = [
  [/run|trail|treadmill/, 'run'], [/cycl|bik|ride/, 'bike'], [/swim/, 'swim'], [/hik|walk/, 'hike'],
  [/yoga|pilates/, 'yoga'], [/climb|boulder/, 'climb'], [/soccer|football|basket|volley|tennis|padel|rugby|hand/, 'team'],
];

export function inferType(w: HevyWorkout, fallback?: SportType): SportType {
  if (w.members?.length) {
    const types = w.members.map(m => inferType(m));
    return types.find(t => t === 'street' || t === 'gym') ?? types[0];
  }
  if (w.garmin) return GARMIN_TYPES.find(([re]) => re.test(w.garmin!.type))?.[1] ?? 'other';
  const t = w.title.toLowerCase();
  if (/street|calisth|traction|pull/.test(t)) return 'street';
  if (/run|course|footing|jog/.test(t) || w.exercises.some(e => e.sets.some(s => (s.distance_meters ?? 0) > 0))) return 'run';
  if (/v[ée]lo|bike|cycl/.test(t)) return 'bike';
  if (/yoga|mobilit/.test(t)) return 'yoga';
  return fallback ?? 'gym';
}

export function weekSessions(plan: SportPlan, workouts: HevyWorkout[], tasks: TaskItem[], dates: string[], today: string): Session[] {
  const { byPlanned, used } = assignWorkouts(plan, workouts);
  const sessions: Session[] = [];
  for (const d of dates) {
    if (!isPlannedDate(plan, d)) continue;
    const type = plan.days[String(parseISO(d).getDay())];
    const w = byPlanned.get(d) ?? null;
    const task = taskForPlanned(tasks, d);
    sessions.push({
      key: `p-${d}`, kind: 'planned', plannedDate: d, type, workout: w, task,
      state: w ? 'done' : d < today ? 'missed' : 'todo',
      sortDate: w ? w.start_time : `${d}T${task?.startTime ?? '23:59'}`,
    });
  }
  for (const w of workouts) {
    if (used.has(w.id) || !dates.includes(workoutDate(w))) continue;
    sessions.push({
      key: `w-${w.id}`, kind: 'extra', plannedDate: null, type: inferType(w), workout: w, task: null,
      state: 'done', sortDate: w.start_time,
    });
  }
  return sessions.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
}

export interface MatchQuestion { workout: HevyWorkout; target: string; missed: boolean }

const LOOKBACK_DAYS = 14;

/**
 * Séances faites un jour non prévu et pas encore rattachées.
 * Renvoie les rattachements évidents (séance replanifiée ce jour-là) et la prochaine question à poser.
 */
export function pendingMatches(plan: SportPlan, workouts: HevyWorkout[], tasks: TaskItem[], today: string) {
  const minDate = toLocalDateStr(addDays(parseISO(today), -LOOKBACK_DAYS));
  const matches = { ...plan.matches };
  const auto: Record<string, string | null> = {};
  let question: MatchQuestion | null = null;
  const sorted = [...workouts].sort((a, b) => a.start_time.localeCompare(b.start_time));
  for (const w of sorted) {
    const d = workoutDate(w);
    if (w.id in matches || isPlannedDate(plan, d) || d < planStart(plan) || d < minDate) continue;
    if (!Object.keys(plan.days).length) continue;
    const covered = assignWorkouts({ ...plan, matches }, workouts).byPlanned;
    // Séance replanifiée exprès ce jour-là : rattachement automatique
    const resched = tasks.find(t => t.sportFor && t.date === d && !covered.has(t.sportFor));
    if (resched?.sportFor) { matches[w.id] = auto[w.id] = resched.sportFor; continue; }
    const week = weekDates(mondayOf(parseISO(d)));
    const missed = week.filter(p => p < d && isPlannedDate(plan, p) && !covered.has(p));
    if (missed.length) { question = { workout: w, target: missed[0], missed: true }; break; }
    const next = Array.from({ length: 7 }, (_, i) => toLocalDateStr(addDays(parseISO(d), i + 1)))
      .find(p => isPlannedDate(plan, p) && !covered.has(p));
    if (next) { question = { workout: w, target: next, missed: false }; break; }
    matches[w.id] = auto[w.id] = null; // rien à remplacer : séance en plus
  }
  return { auto, question };
}

/** Flamme : semaines d'affilée avec au moins une séance (la semaine en cours ne casse pas la série) */
export function flame(workouts: HevyWorkout[], today: string) {
  const weeks = new Set(workouts.map(w => toLocalDateStr(mondayOf(parseISO(workoutDate(w))))));
  let cursor = mondayOf(parseISO(today));
  const lit = weeks.has(toLocalDateStr(cursor));
  if (!lit) cursor = addDays(cursor, -7);
  let count = 0;
  while (weeks.has(toLocalDateStr(cursor))) { count++; cursor = addDays(cursor, -7); }
  return { lit, count };
}

/** Plus longue série de semaines avec au moins une séance */
export function flameRecord(workouts: HevyWorkout[]) {
  const weeks = [...new Set(workouts.map(w => toLocalDateStr(mondayOf(parseISO(workoutDate(w))))))].sort();
  let best = 0, run = 0, prev: string | null = null;
  for (const wk of weeks) {
    run = prev && toLocalDateStr(addDays(parseISO(prev), 7)) === wk ? run + 1 : 1;
    best = Math.max(best, run);
    prev = wk;
  }
  return best;
}

/** Pièces du puzzle d'une semaine : une par jour prévu ; elle est gagnée dès qu'une séance couvre ce jour */
export function weekPieces(plan: SportPlan, units: HevyWorkout[], dates: string[]) {
  const { byPlanned } = assignWorkouts(plan, units);
  const planned = dates.filter(d => isPlannedDate(plan, d));
  const done = planned.filter(d => byPlanned.has(d));
  return { planned, done, count: done.length, total: planned.length };
}
