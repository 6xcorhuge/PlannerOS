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
  /** Activités reçues pas encore ajoutées : id → heure de détection (ajout automatique 2 h après) */
  pending?: Record<string, number>;
  /** Semaines (lundi) où l'on a déjà proposé de compléter le puzzle avec une séance en plus */
  bonusAsked?: string[];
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
    // null : activité enregistrée « hors séance » ; une date : rattachée à une autre séance
    if (plan.matches[w.id] !== undefined && plan.matches[w.id] !== d) continue;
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
    const planned = isPlannedDate(plan, d);
    if (planned && byPlanned.has(d)) out[d] = workoutDate(byPlanned.get(d)!) === d ? 'done' : 'moved';
    else if (workoutDays.has(d) && !planned) out[d] = 'done';
    else if (!planned) out[d] = 'none';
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

export interface MatchQuestion { workout: HevyWorkout; target: string; missed: boolean; bonus?: boolean; week?: string }

const LOOKBACK_DAYS = 14;

/** Délai avant qu'une activité reçue soit ajoutée automatiquement */
export const PENDING_MS = 2 * 3600_000;
export const isPending = (plan: SportPlan, id: string, now = Date.now()) => {
  const t = plan.pending?.[id];
  return t !== undefined && now - t < PENDING_MS;
};

/** Une vraie séance : au moins 300 kcal ou 45 min */
export function isSubstantial(w: HevyWorkout) {
  const g = w.garmin ?? w.watch;
  const minutes = (Date.parse(w.end_time) - Date.parse(w.start_time)) / 60000;
  return (g?.calories ?? 0) >= 300 || minutes >= 45;
}

/** Pièces du puzzle d'une semaine : une par jour prévu couvert par une séance */
export function weekPieces(plan: SportPlan, units: HevyWorkout[], monday: string) {
  const dates = weekDates(parseISO(monday));
  const planned = dates.filter(d => isPlannedDate(plan, d));
  const { byPlanned } = assignWorkouts(plan, units);
  const done = planned.filter(d => byPlanned.has(d));
  return { planned, done, total: planned.length, count: done.length };
}

/** Semaine en feu : toutes les séances prévues faites (avant le planning : au moins une séance) */
export function weekLit(plan: SportPlan, units: HevyWorkout[], monday: string) {
  const p = weekPieces(plan, units, monday);
  if (p.total > 0) return p.count === p.total;
  if (monday >= planStart(plan) && Object.keys(plan.days).length) return false;
  const end = toLocalDateStr(addDays(parseISO(monday), 6));
  return units.some(w => { const d = workoutDate(w); return d >= monday && d <= end; });
}

/**
 * Rattachements automatiques (séance replanifiée ce jour-là), et en fin de semaine,
 * proposition d'utiliser une vraie séance en plus pour compléter le puzzle.
 */
export function pendingMatches(plan: SportPlan, workouts: HevyWorkout[], tasks: TaskItem[], today: string, now = new Date()) {
  const minDate = toLocalDateStr(addDays(parseISO(today), -LOOKBACK_DAYS));
  const matches = { ...plan.matches };
  const auto: Record<string, string | null> = {};
  let question: MatchQuestion | null = null;
  for (const w of [...workouts].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    const d = workoutDate(w);
    if (w.id in matches || isPlannedDate(plan, d) || d < planStart(plan) || d < minDate) continue;
    const covered = assignWorkouts({ ...plan, matches }, workouts).byPlanned;
    const resched = tasks.find(t => t.sportFor && t.date === d && !covered.has(t.sportFor));
    if (resched?.sportFor) matches[w.id] = auto[w.id] = resched.sportFor;
  }
  if (!Object.keys(plan.days).length) return { auto, question };
  // Dimanche à partir de midi (semaine en cours), ou lundi (semaine qui vient de finir)
  const day = now.getDay();
  const thisMonday = toLocalDateStr(mondayOf(parseISO(today)));
  const week = day === 0 && now.getHours() >= 12 ? thisMonday : day === 1 ? toLocalDateStr(addDays(parseISO(thisMonday), -7)) : null;
  if (week && !(plan.bonusAsked ?? []).includes(week)) {
    const p = weekPieces({ ...plan, matches }, workouts, week);
    const missing = p.planned.filter(d => !p.done.includes(d));
    if (p.total > 0 && missing.length) {
      const { used } = assignWorkouts({ ...plan, matches }, workouts);
      const end = toLocalDateStr(addDays(parseISO(week), 6));
      const extra = workouts
        .filter(w => !used.has(w.id) && isSubstantial(w) && workoutDate(w) >= week && workoutDate(w) <= end)
        .sort((a, b) => ((b.garmin ?? b.watch)?.calories ?? 0) - ((a.garmin ?? a.watch)?.calories ?? 0))[0];
      if (extra) question = { workout: extra, target: missing[0], missed: true, bonus: true, week };
    }
  }
  return { auto, question };
}

/** Flamme : semaines en feu d'affilée (la semaine en cours ne casse pas la série tant qu'elle n'est pas finie) */
export function flame(plan: SportPlan, units: HevyWorkout[], today: string) {
  const monday = toLocalDateStr(mondayOf(parseISO(today)));
  const lit = weekLit(plan, units, monday);
  let cursor = lit ? parseISO(monday) : addDays(parseISO(monday), -7);
  let count = 0;
  for (let i = 0; i < 520 && weekLit(plan, units, toLocalDateStr(cursor)); i++) { count++; cursor = addDays(cursor, -7); }
  const pieces = weekPieces(plan, units, monday);
  return { lit, count, pieces: { count: pieces.count, total: pieces.total } };
}

/** Plus longue série de semaines en feu */
export function flameRecord(plan: SportPlan, units: HevyWorkout[], today: string) {
  const first = [...units].sort((a, b) => a.start_time.localeCompare(b.start_time))[0];
  if (!first) return 0;
  let cursor = mondayOf(parseISO(workoutDate(first)));
  const end = mondayOf(parseISO(today));
  let best = 0, run = 0;
  while (cursor <= end) {
    run = weekLit(plan, units, toLocalDateStr(cursor)) ? run + 1 : 0;
    best = Math.max(best, run);
    cursor = addDays(cursor, 7);
  }
  return best;
}

/** Activités reçues qui pourraient correspondre à une séance prévue : en attente, ou faites ces jours-là sans être rattachées */
export function activityCandidates(plan: SportPlan, workouts: HevyWorkout[], dates: string[], now = Date.now()) {
  const grouped = new Set(Object.values(plan.groups ?? {}).flatMap(g => g.members));
  const validated = workouts.filter(w => !isPending(plan, w.id, now));
  const { used } = assignWorkouts(plan, validated);
  return workouts
    .filter(w => !grouped.has(w.id) && plan.matches[w.id] === undefined && !used.has(w.id))
    .filter(w => isPending(plan, w.id, now) || dates.includes(workoutDate(w)))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
}
