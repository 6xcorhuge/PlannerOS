// Saisie au clavier de l'app : ce que chaque touche change dans une case (kg, répétitions, temps).
import { num } from './calc';
import type { SetLog } from './types';

export type Field = 'kg' | 'reps' | 's';
export type Key = 'plus' | 'minus' | 'sign' | 'del' | ',' | `${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
const MAX: Record<Field, number> = { kg: 999, reps: 999, s: 5999 };
const STEP: Record<Field, number> = { kg: 2.5, reps: 1, s: 5 };

/** Texte tapé → valeur ; undefined : case vide. Temps : les deux derniers chiffres sont les secondes (« 105 » → 1:05) */
export function readField(field: Field, text: string): number | undefined {
  const neg = text.startsWith('-'), t = text.replace('-', '');
  if (!/\d/.test(t)) return undefined;
  if (field === 's') return Math.min(MAX.s, Number(t.slice(0, -2) || 0) * 60 + Number(t.slice(-2)));
  const v = Number(t.replace(',', '.'));
  return neg ? -v : v;
}
/** Valeur → texte de départ quand on reprend la saisie */
export const writeField = (field: Field, v: number | undefined): string => {
  if (v === undefined) return '';
  if (field === 's') return `${Math.floor(v / 60) || ''}${String(v % 60).padStart(Math.floor(v / 60) ? 2 : 1, '0')}`;
  return `${v < 0 ? '-' : ''}${String(Math.abs(v)).replace('.', ',')}`;
};
/** text null : rien de tapé encore, `shown` est la valeur affichée (la sienne, ou celle proposée en gris) */
export function press(field: Field, text: string | null, shown: number | undefined, key: Key): string {
  const cur = text ?? '';
  if (key === 'plus' || key === 'minus') {
    const from = text === null ? shown ?? 0 : readField(field, cur) ?? 0;
    const v = Math.round((from + (key === 'plus' ? 1 : -1) * STEP[field]) * 100) / 100;
    return writeField(field, Math.max(field === 'kg' ? -MAX.kg : 0, Math.min(MAX[field], v)));
  }
  if (key === 'sign') {
    if (field !== 'kg') return cur;
    const base = text === null ? writeField(field, shown) : cur;
    return base.startsWith('-') ? base.slice(1) : `-${base}`;
  }
  if (key === 'del') return (text === null ? writeField(field, shown) : cur).slice(0, -1);
  if (key === ',') return field !== 'kg' || cur.includes(',') ? cur : `${/\d/.test(cur) ? cur : `${cur}0`},`;
  const next = (field === 's' && cur === '0') || cur === '0' ? key : cur === '-0' ? `-${key}` : cur + key;
  const digits = next.replace('-', ''), [int, dec = ''] = digits.split(',');
  return (field === 's' ? digits.length > 4 : int.length > 3 || dec.length > 2) ? cur : next;
}
/** Ce que la case montre pendant la frappe */
export const shownText = (field: Field, text: string): string => {
  if (field === 's') { const d = text.padStart(3, '0'); return `${Number(d.slice(0, -2))}:${d.slice(-2)}`; }
  return text.startsWith('-') ? `−\u00a0${text.slice(1)}` : text;
};
export const valueText = (field: Field, v: number | undefined, clock: (s: number) => string): string => (v === undefined ? '' : field === 's' ? clock(v) : num(v));
export const order = (mode: 'reps' | 'time' | 'load-time'): Field[] => (mode === 'reps' ? ['kg', 'reps'] : mode === 'time' ? ['s'] : ['kg', 's']);
export type Shown = Pick<SetLog, Field>;

const RPE: Record<string, [string, string]> = {
  6: ['Effort modéré', 'Il te restait 4 répétitions ou plus'], 6.5: ['Effort modéré', 'Il te restait 3 ou 4 répétitions'], 7: ['Effort soutenu', 'Il te restait 3 répétitions'],
  7.5: ['Effort soutenu', 'Il te restait 2 ou 3 répétitions'], 8: ['Effort important', 'Il te restait 2 répétitions'], 8.5: ['Effort important', 'Il te restait 1 ou 2 répétitions'],
  9: ['Effort très dur', 'Il te restait 1 répétition'], 9.5: ['Presque au maximum', 'Il te restait peut-être 1 répétition'], 10: ['Effort maximal', 'Il ne te restait rien'],
};
export const RPES = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
export const rpeText = (v: number) => RPE[String(v)];
