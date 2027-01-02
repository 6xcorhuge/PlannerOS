// Les 18 mesures du corps : noms, unités, bornes. Un élément par jour (`mes:<date>`) avec seulement les valeurs notées.
import { toLocalDateStr } from '@/lib/dateUtils';

export interface Measure { id: string; label: string; unit: 'kg' | '%' | 'cm' | ''; max: number; group: 'Corps' | 'Buste' | 'Bras et jambes'; pair?: string; side?: string }
const both = (id: string, name: string, woman = false): Measure[] => [
  { id: `${id}_g`, label: `${name} gauche`, unit: 'cm', max: 200, group: 'Bras et jambes', pair: name, side: 'Gauche' },
  { id: `${id}_d`, label: `${name} ${woman ? 'droite' : 'droit'}`, unit: 'cm', max: 200, group: 'Bras et jambes', pair: name, side: woman ? 'Droite' : 'Droit' },
];
export const MEASURES: Measure[] = [
  { id: 'poids', label: 'Poids', unit: 'kg', max: 400, group: 'Corps' },
  { id: 'gras', label: 'Masse grasse', unit: '%', max: 90, group: 'Corps' },
  { id: 'maigre', label: 'Masse maigre', unit: 'kg', max: 300, group: 'Corps' },
  { id: 'imc', label: 'IMC', unit: '', max: 90, group: 'Corps' },
  ...([['cou', 'Cou'], ['epaules', 'Épaules'], ['poitrine', 'Poitrine'], ['taille', 'Taille'], ['abdomen', 'Abdomen'], ['hanche', 'Hanche']] as const)
    .map(([id, label]): Measure => ({ id, label, unit: 'cm', max: 300, group: 'Buste' })),
  ...both('biceps', 'Biceps'), ...both('avantbras', 'Avant-bras'), ...both('cuisse', 'Cuisse', true), ...both('mollet', 'Mollet'),
];

/** « 74,5 kg » ; les kilos et les pour-cent gardent toujours une décimale, pour lire une colonne d'un coup d'œil */
export const measureText = (m: Measure, v: number) =>
  `${v.toLocaleString('fr-FR', { minimumFractionDigits: m.unit === 'cm' ? 0 : 1, maximumFractionDigits: 1 })}${m.unit && `\u00a0${m.unit}`}`;

/** Saisie → valeur au dixième ; null : case vide ; undefined : illisible ou impossible */
export function parseMeasure(m: Measure, text: string): number | null | undefined {
  const t = text.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!t) return null;
  if (!/^\d{1,3}(\.\d*)?$/.test(t)) return undefined;
  const v = Math.round(Number(t) * 10) / 10;
  return v > 0 && v <= m.max ? v : undefined;
}

/** Valeur venue d'Apple Santé, à côté de celle notée à la main ; 0 : effacée ici */
export const santeKey = (id: string) => `s_${id}`;
/** Valeur d'un jour : la main d'abord, sinon Santé */
export const dayValue = (v: Record<string, number>, id: string): number | undefined => v[id] ?? (v[santeKey(id)] || undefined);

export interface MeasureRow { date: string; value: number; /** venue de Garmin (lue, jamais recopiée) ou d'Apple Santé */ from?: 'Garmin' | 'Santé' }
/** Historique d'une mesure, du plus ancien au plus récent. Poids : ceux de Garmin s'y ajoutent, sauf les jours où il est noté à la main */
export function measureRows(id: string, days: [string, Record<string, number>][], health: Record<string, { weightKg?: number }>): MeasureRow[] {
  const map = new Map<string, MeasureRow>();
  if (id === 'poids') for (const [date, h] of Object.entries(health)) if (h.weightKg) map.set(date, { date, value: h.weightKg, from: 'Garmin' });
  for (const [date, v] of days) { const value = dayValue(v, id); if (value !== undefined) map.set(date, { date, value, ...(v[id] === undefined ? { from: 'Santé' as const } : {}) }); }
  return [...map.values()].filter(r => r.date <= toLocalDateStr()).sort((a, b) => a.date.localeCompare(b.date));
}

/** Évolution sur un mois : par rapport à la valeur d'il y a 30 jours, ou à la plus ancienne si elle a plus d'une semaine */
export function monthChange(rows: MeasureRow[]): { delta: number; days: number } | null {
  const last = rows[rows.length - 1];
  if (!last) return null;
  const gap = (r: MeasureRow) => Math.round((Date.parse(last.date) - Date.parse(r.date)) / 86_400_000);
  const ref = [...rows].reverse().find(r => gap(r) >= 30) ?? rows[0], days = gap(ref);
  return days >= 7 && days <= 60 ? { delta: Math.round((last.value - ref.value) * 10) / 10, days } : null;
}
