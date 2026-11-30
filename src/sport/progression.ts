// Programme générique « 5 exercices × étoiles » (repris de Foyerr / app-suivi).
// Source de vérité unique de la progression par étoiles.
import type { ExerciseId } from './types';

export type StarLevel = 1 | 2 | 3 | 4 | 5;
export interface Level { stars: StarLevel; practice: string[]; cap: string; negativeSeconds?: number }
export interface ExerciseDef { id: ExerciseId; name: string; levels: [Level, Level, Level, Level, Level] }

export const MAX_STARS = 5;

export const EXERCISES: ExerciseDef[] = [
  {
    id: 'pompes',
    name: 'Pompes',
    levels: [
      { stars: 1, practice: ['Pompes inclinées (mains sur barre basse)'], cap: '3×15' },
      { stars: 2, practice: ['Pompes classiques'], cap: '3×20' },
      {
        stars: 3,
        practice: ['Pompes diamant', 'Pompes déclinées (pieds sur barre basse)'],
        cap: '3×15 diamant',
      },
      { stars: 4, practice: ['Pompes archer', 'Pompes pseudo-planche'], cap: '3×8/côté archer' },
      {
        stars: 5,
        practice: ['Pompe à 1 bras (inclinée → au sol)', 'Pompes claquées'],
        cap: '3×5/côté à 1 bras',
      },
    ],
  },
  {
    id: 'tractions',
    name: 'Tractions',
    levels: [
      { stars: 1, practice: ['Australian pull-ups', 'Suspension active'], cap: '3×15 + 60 s' },
      {
        stars: 2,
        practice: ['Négatives (5 s)', 'Tractions avec élastique'],
        cap: '3×8 avec élastique léger',
        negativeSeconds: 5,
      },
      {
        stars: 3,
        practice: ['Tractions strictes (pronation + supination)'],
        cap: '3×10',
      },
      { stars: 4, practice: ['Chest-to-bar', 'Tractions archer'], cap: '3×6/côté archer' },
      {
        stars: 5,
        practice: ['Muscle-up (élastique → strict)', 'Traction 1 bras assistée'],
        cap: '5 muscle-ups stricts',
      },
    ],
  },
  {
    id: 'dips',
    name: 'Dips',
    levels: [
      {
        stars: 1,
        practice: ['Support statique bras tendus', 'Dips avec élastique'],
        cap: '60 s + 3×12',
      },
      {
        stars: 2,
        practice: ['Négatives (5 s)', 'Dips élastique léger'],
        cap: '3×8 négatives',
        negativeSeconds: 5,
      },
      { stars: 3, practice: ['Dips stricts'], cap: '3×15' },
      {
        stars: 4,
        practice: ['Dips tempo 3-1-3', 'Dips barre droite (barre basse)'],
        cap: '3×20 stricts + 3×10 barre droite',
      },
      { stars: 5, practice: ['Dips russes', 'Dips coréens'], cap: '3×8 russes' },
    ],
  },
  {
    id: 'squats',
    name: 'Squats',
    levels: [
      { stars: 1, practice: ['Squat au poids du corps'], cap: '3×25' },
      {
        stars: 2,
        practice: ['Fentes', 'Squat bulgare (pied arrière sur barre basse)'],
        cap: '3×12/jambe bulgare',
      },
      {
        stars: 3,
        practice: ['Pistol assisté (barre ou élastique)', 'Squats sautés'],
        cap: '3×8/jambe',
      },
      { stars: 4, practice: ['Pistol strict', 'Shrimp squat'], cap: '3×5/jambe pistol' },
      { stars: 5, practice: ['Shrimp squat avancé', 'Pistol sauté'], cap: '3×8/jambe shrimp' },
    ],
  },
  {
    id: 'abdos',
    name: 'Abdos',
    levels: [
      { stars: 1, practice: ['Gainage', 'Hollow body groupé'], cap: '60 s + 30 s' },
      {
        stars: 2,
        practice: ['Hollow body complet', 'Relevés de genoux suspendu'],
        cap: '45 s + 3×15',
      },
      {
        stars: 3,
        practice: ['Relevés jambes tendues', 'L-sit groupé (barres dips)'],
        cap: '3×10 + 20 s',
      },
      { stars: 4, practice: ['Toes-to-bar', 'L-sit complet'], cap: '3×10 + 20 s' },
      {
        stars: 5,
        practice: ['Windshield wipers', 'Dragon flag (tenir barre basse)'],
        cap: '3×8 + 3×5',
      },
    ],
  },
];

export function getExercise(id: ExerciseId): ExerciseDef {
  return EXERCISES.find(e => e.id === id)!;
}

export function getLevel(id: ExerciseId, stars: number): Level {
  const s = Math.min(MAX_STARS, Math.max(1, Math.round(stars)));
  return getExercise(id).levels[s - 1];
}
