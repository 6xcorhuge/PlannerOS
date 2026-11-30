// Règles de l'onglet Sport (reprises de Foyerr), en fonctions pures.
import { EXERCISE_IDS, DEFAULT_TRAINING_DAYS, type ExerciseId, type ScheduleEntry, type SportState, type StarEvent, type Weekday } from './types';
import { MAX_STARS } from './progression';

// ---------- Dates ----------
export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(k: string, n: number): string {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
/** 0 = lundi … 6 = dimanche */
export function weekdayOf(k: string): Weekday {
  return ((parseKey(k).getDay() + 6) % 7) as Weekday;
}
export function mondayOf(k: string): string {
  return addDays(k, -weekdayOf(k));
}

// ---------- Planning ----------
export function trainingDaysFor(date: string, schedule: ScheduleEntry[]): Weekday[] {
  let current = schedule[0];
  if (!current) return DEFAULT_TRAINING_DAYS;
  for (const e of schedule) if (e.from <= date && e.from >= current.from) current = e;
  return current.days;
}
export function isTrainingDay(date: string, schedule: ScheduleEntry[]): boolean {
  return trainingDaysFor(date, schedule).includes(weekdayOf(date));
}

// ---------- Flamme ----------
/**
 * +1 par jour d'entraînement prévu et fait ; repos neutre ; jour prévu passé et
 * non fait = 0. Aujourd'hui compte s'il est déjà fait, sinon il est en attente
 * (il ne casse pas la flamme tant que la journée n'est pas finie).
 */
export function computeFlame(s: SportState, today: string): number {
  let flame = 0;
  for (let d = s.startDate; d <= today; d = addDays(d, 1)) {
    if (!isTrainingDay(d, s.schedule)) continue;
    const done = !!s.days[d]?.workout;
    if (done) flame += 1;
    else if (d < today) flame = 0;
  }
  return flame;
}

/**
 * Semaines en feu consécutives : semaines lundi → dimanche terminées, entièrement
 * après le premier jour, sans aucun jour d'entraînement prévu manqué.
 */
export function computeFireWeeks(s: SportState, today: string): number {
  let weeks = 0;
  const firstMonday = weekdayOf(s.startDate) === 0 ? s.startDate : addDays(mondayOf(s.startDate), 7);
  for (let mon = firstMonday; addDays(mon, 6) < today; mon = addDays(mon, 7)) {
    let ok = true;
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i);
      if (isTrainingDay(d, s.schedule) && !s.days[d]?.workout) { ok = false; break; }
    }
    weeks = ok ? weeks + 1 : 0;
  }
  return weeks;
}

// ---------- Étoiles ----------
export interface Progress { stars: number; streak: number }
export type AllProgress = Record<ExerciseId, Progress>;
export const SUCCESSES_TO_LEVEL_UP = 2;

export function computeProgress(events: StarEvent[], through?: string): AllProgress {
  const p = Object.fromEntries(EXERCISE_IDS.map(id => [id, { stars: 1, streak: 0 }])) as AllProgress;
  const sorted = [...events]
    .filter(e => !through || e.date <= through)
    .sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
  for (const e of sorted) {
    const cur = p[e.exercise];
    if (e.kind === 'set') { cur.stars = Math.min(MAX_STARS, Math.max(1, e.stars ?? 1)); cur.streak = 0; }
    else if (e.kind === 'fail') cur.streak = 0;
    else {
      cur.streak += 1;
      if (cur.streak >= SUCCESSES_TO_LEVEL_UP && cur.stars < MAX_STARS) { cur.stars += 1; cur.streak = 0; }
    }
  }
  return p;
}

// ---------- Pièces ----------
/**
 * Un gain par jour d'entraînement fait : 10 × somme des étoiles × 0,6
 * × multiplicateur (1 + 0,1 × semaines en feu, max ×1,5). Les bonus repas et
 * sommeil (+0,2 chacun) arriveront avec ces modules.
 */
export function computeCoins(s: SportState, today: string): number {
  let total = 0;
  for (let d = s.startDate; d <= today; d = addDays(d, 1)) {
    if (!s.days[d]?.workout) continue;
    const prog = computeProgress(s.starEvents, d);
    const base = 10 * EXERCISE_IDS.reduce((n, id) => n + prog[id].stars, 0);
    const weeks = computeFireWeeks(s, d);
    total += Math.round(base * 0.6 * (1 + 0.1 * Math.min(5, weeks)));
  }
  return total;
}

// ---------- Ronds des jours ----------
export type DayRing = 'before-start' | 'rest' | 'training-upcoming' | 'training-today' | 'done' | 'missed';

export function dayRing(s: SportState, date: string, today: string): DayRing {
  if (date < s.startDate) return 'before-start';
  const training = isTrainingDay(date, s.schedule);
  if (s.days[date]?.workout) return 'done';
  if (!training) return 'rest';
  if (date === today) return 'training-today';
  return date < today ? 'missed' : 'training-upcoming';
}

export function weekLabel(offset: number): string {
  if (offset === 0) return 'Cette semaine';
  if (offset === 1) return 'La semaine dernière';
  return `Il y a ${offset} semaines`;
}
