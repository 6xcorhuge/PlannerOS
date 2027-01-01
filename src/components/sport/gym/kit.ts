// Couleurs, textes et petits calculs d'affichage communs aux écrans de musculation.
import { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAppStore } from '@/store/useAppStore';
import { complement, ink } from '@/lib/contrast';
import { toLocalDateStr } from '@/lib/dateUtils';
import { useGym } from '@/sport/gym/store';
import { exoById, exoFromHevy } from '@/sport/gym/catalog';
import { clock, restText, type ExoOf } from '@/sport/gym/calc';
import { MAX_REST, REST_STEP, type Exo } from '@/sport/gym/types';
import { formatMinutes } from '@/sport/hevy';
import { sportMeta } from '@/sport/icons';
import type { ExerciseInfo } from '@/sport/progress';
import { useSportStore } from '@/sport/useSportStore';

export const P = { color: 'var(--text-primary)' } as const;
export const S = { color: 'var(--text-secondary)' } as const;
export const CARD = { backgroundColor: 'var(--bg-card)' } as const;
export const SOFT = { backgroundColor: 'var(--bg-secondary)' } as const;
/** Posé sur --bg-secondary : bouton d'un cran plus clair (ou plus foncé) */
export const LIFT = { backgroundColor: 'color-mix(in srgb, var(--text-primary) 12%, var(--bg-secondary))' } as const;

/** Exercice d'après son identifiant : catalogue, sur mesure, sinon Hevy */
export function useExoOf(): ExoOf {
  const items = useGym(s => s.items);
  const templates = useSportStore(s => s.templates);
  return useMemo(() => (id, title) => exoById(items, id) ?? exoFromHevy(id, title, templates[id]), [items, templates]);
}
export const imageOf = (e: Exo | null | undefined) => (e?.img ? `/exos/${e.img}.webp` : null);
/** Couleur des routines : la complémentaire de celle de l'app, lisible dans les deux thèmes */
export function useRoutineColor() {
  const { accentColor } = useAppStore(s => s.settings);
  const theme = useAppStore(s => s.settings.themeMode);
  return useMemo(() => { const c = complement(accentColor); return { color: c, text: ink(c), bg: `color-mix(in srgb, ${c} 24%, transparent)` }; }, [accentColor, theme]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** « 29 déc. » ; l'année seulement si c'est plus vieux qu'un an */
export const shortDate = (d: string, today = toLocalDateStr()) => format(parseISO(d), d > `${Number(today.slice(0, 4)) - 1}${today.slice(4)}` ? 'd MMM' : 'd MMM yyyy', { locale: fr });

/** Course et vélo : l'icône du sport à la place de l'image */
export const sportOf = (info: Pick<ExerciseInfo, 'kind'> | null) => (info?.kind === 'run' || info?.kind === 'bike' ? sportMeta(info.kind) : null);
export const restStep = (v: number, d: number) => Math.min(MAX_REST, Math.max(0, v + d * REST_STEP));
export const restLabel = (v: number) => (v ? restText(v) : 'Aucune');

export const zoneLabel = (e: Exo) => e.zone ?? 'Corps entier';
export const durationText = (sec: number) => (sec < 3600 ? clock(sec) : formatMinutes(Math.floor(sec / 60)));
export const isFuture = (iso: string) => Date.parse(iso) > Date.now();
/** Jour, début et fin ; une fin avant le début tombe le lendemain */
export function spanOf(day: string, from: string, to: string): { start: string; end: string } {
  const a = new Date(`${day}T${from}:00`), b = new Date(`${day}T${to}:00`);
  if (b <= a) b.setDate(b.getDate() + 1);
  return { start: a.toISOString(), end: b.toISOString() };
}
/** Graduations rondes qui encadrent les valeurs (deux à quatre) ; time : en minutes rondes */
export function niceTicks(lo: number, hi: number, time = false): number[] {
  if (hi - lo < 1e-9) { const pad = Math.max(1, Math.abs(hi) * 0.05); lo -= pad; hi += pad; }
  const raw = (hi - lo) / 2;
  let step: number;
  if (time) step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].find(s => s >= raw) ?? Math.ceil(raw / 3600) * 3600;
  else { const p = 10 ** Math.floor(Math.log10(raw)), n = raw / p; step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  const out: number[] = [];
  for (let k = Math.floor(lo / step + 1e-9); k * step < hi + step - 1e-9; k++) out.push(Math.round(k * step * 1e6) / 1e6);
  return out;
}

/** Mois écrits sous la courbe : toujours le mois en cours, puis un sur n en remontant (cinq au plus) */
export function monthLabels(start: string, end: string): { at: string; text: string }[] {
  const a = parseISO(start), b = parseISO(end);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
  const every = [1, 2, 3, 6, 12, 24, 36, 60].find(n => months / n <= 5) ?? 120;
  const out: { at: string; text: string }[] = [];
  for (let i = months - 1; i >= 0; i -= every) {
    const d = new Date(a.getFullYear(), a.getMonth() + i, 1), at = format(d, 'yyyy-MM-dd');
    out.unshift({ at: at < start ? start : at, text: format(d, months > 12 ? 'MMM yy' : 'MMM', { locale: fr }) });
  }
  return out;
}

