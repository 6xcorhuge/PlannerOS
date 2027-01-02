// Musculation dans PlannerOS (sans Hevy) : formes des données. On n'enregistre que des faits ;
// volume, médailles, records et répartition se recalculent (calc.ts).
//
// Chaque élément a une clé et porte sa date de modification (le plus récent gagne) :
//   ex:<id>    exercice sur mesure        fav:<id>   exercice favori
//   rt:<id>    routine                    jour:<0-6> routine prévue ce jour de semaine (getDay)
//   se:<id>    séance faite               mes:<AAAA-MM-JJ> mesures du corps (chiffrées avant envoi)
//   hv:<id>    exercice Hevy relié         ph:<id>   vignette d'une photo
import type { Media } from '../hevy';
import type { SportType } from '../icons';

/** Les 6 zones de la toile */
export const ZONES = ['Pectoraux', 'Dos', 'Épaules', 'Bras', 'Tronc', 'Jambes'] as const;
export type Zone = (typeof ZONES)[number];

/** Ce qu'on note : répétitions, temps, ou charge et temps (portés, traîneau) */
export type Mode = 'reps' | 'time' | 'load-time';

/** Un exercice, du catalogue ou sur mesure */
export interface Exo {
  id: string;
  name: string;
  /** Zone principale ; null : « Corps entier » */
  zone: Zone | null;
  /** Autres zones touchées (un tiers de point chacune) */
  others: Zone[];
  /** Muscles secondaires en toutes lettres (fiche) */
  detail: string;
  mode: Mode;
  /** On porte tout son poids (tractions, dips…) : sert seulement à la médaille */
  body: boolean;
  /** Image (nom du fichier dans /exos), absente : lettre */
  img: string | null;
  /** Anciens noms, pour la recherche */
  olds: string;
  custom?: boolean;
}

export interface CustomExo { id: string; name: string; zone: Zone | null; others: Zone[]; mode: 'reps' | 'time' }

/** Exercice prévu dans une routine : séries et récupération (s) */
/** ss : exercices d'un même superset (voir superset.ts). Le même exercice peut revenir plusieurs fois */
export interface RoutineItem { ex: string; sets: number; rest: number; ss?: string }
export interface Routine { id: string; name: string; order: number; items: RoutineItem[] }

/** Une série faite. Kilos négatifs : assistance ; absents : poids du corps */
/** t : série particulière venue de Hevy (absent : normale) ; m : mètres */
export interface SetLog { kg?: number; reps?: number; s?: number; rpe?: number; m?: number; t?: 'warmup' | 'dropset' | 'failure' }
export interface SessionExo { ex: string; /** nom au moment de la séance */ name: string; rest?: number; mode: Mode; sets: SetLog[]; ss?: string; /** exercice d'origine chez Hevy */ hv?: string; note?: string }
/** Séance copiée de Hevy. at : version copiée ; own : corrigée ici depuis, Hevy ne la modifie plus */
export interface FromHevy { id: string; at: string; as?: SportType; own?: true }
export interface GymSession {
  id: string;
  type: 'gym' | 'street';
  start: string;
  end: string;
  /** Routine lancée, avec une copie de son nom et de ses exercices : modifier la routine ne change pas le passé */
  rt?: { id: string; name: string; exos: string[] };
  /** Titre libre ; absent : nom de la routine ou « Entraînement libre » */
  title?: string;
  exos: SessionExo[];
  note?: string;
  media?: Media[];
  kcal?: number;
  from?: FromHevy;
}

export const DEFAULT_SETS = 3;
export const DEFAULT_REST = 120;
export const MAX_SETS = 10;
export const MAX_REST = 600;
export const REST_STEP = 15;
export const LIBRE = 'Entraînement libre';

export const isGymType = (t: SportType | undefined): t is 'gym' | 'street' => t === 'gym' || t === 'street';

export interface Item { updatedAt: number; data?: unknown; deleted?: boolean }
export type Items = Record<string, Item>;
