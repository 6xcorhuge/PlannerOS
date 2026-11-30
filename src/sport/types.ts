// Types de l'onglet Sport. Dates au format AAAA-MM-JJ (jour calendaire local).
export const EXERCISE_IDS = ['pompes', 'tractions', 'dips', 'squats', 'abdos'] as const;
export type ExerciseId = (typeof EXERCISE_IDS)[number];

/** 0 = lundi … 6 = dimanche */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface ScheduleEntry { from: string; days: Weekday[] }

export interface StarEvent {
  id: number;
  date: string;
  exercise: ExerciseId;
  kind: 'set' | 'success' | 'fail';
  stars: number | null;
}

export interface SportDay {
  /** Séance (ou activité du jour) faite */
  workout: boolean;
  workoutAt?: number;
}

export type ProgramId = 'generic';

export interface SportState {
  version: 1;
  programId: ProgramId;
  /** Premier jour d'utilisation : rien avant ne compte comme manqué */
  startDate: string;
  schedule: ScheduleEntry[];
  days: Record<string, SportDay>;
  starEvents: StarEvent[];
  /** Pièces déjà affichées (pour animer le gain) */
  flameMode: 'days' | 'weeks';
  updatedAt: number;
}

/** Lundi, mercredi, vendredi */
export const DEFAULT_TRAINING_DAYS: Weekday[] = [0, 2, 4];
