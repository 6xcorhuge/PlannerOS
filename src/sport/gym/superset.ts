// Supersets : des exercices enchaînés, une série de chacun à tour de rôle, et le repos seulement à la fin du tour.
// Deux exercices ou plus (un circuit). Le même repère `ss` les relie, dans une routine comme dans une séance.
import { generateId } from '@/lib/dateUtils';

export interface Linkable { ss?: string; rest?: number }

const without = <T extends Linkable>(x: T): T => { if (!x.ss) return x; const y = { ...x }; delete y.ss; return y; };
/** Un superset qui n'a plus qu'un exercice n'en est plus un */
export function tidy<T extends Linkable>(list: T[]): T[] {
  return list.map(x => (x.ss && list.filter(y => y.ss === x.ss).length < 2 ? without(x) : x));
}
export interface SupersetPlace { /** Rang du superset dans la liste : sa couleur et sa lettre */ n: number; first: boolean; last: boolean }
/** Place de chaque exercice dans son superset (null : seul) */
export function supersetPlaces(list: Linkable[]): (SupersetPlace | null)[] {
  const ids = [...new Set(tidy(list).flatMap(x => x.ss ?? []))];
  return list.map((x, i) => {
    const n = x.ss ? ids.indexOf(x.ss) : -1;
    return n < 0 ? null : { n, first: !list.slice(0, i).some(y => y.ss === x.ss), last: !list.slice(i + 1).some(y => y.ss === x.ss) };
  });
}
/** L'exercice `at` est enchaîné avec ceux choisis (aucun : il redevient seul). Ils se rangent côte à côte et partagent le même repos */
export function setSuperset<T extends Linkable>(list: T[], at: number, chosen: number[]): T[] {
  const me = list[at], old = me.ss;
  const freed = list.map(x => (old && x.ss === old ? without(x) : x));
  if (!chosen.length) return tidy(freed);
  const members = [...new Set([at, ...chosen])].sort((a, b) => a - b), ss = old ?? generateId();
  const group = members.map(i => ({ ...freed[i], ss, rest: me.rest })), first = members[0];
  return tidy([...freed.slice(0, first), ...group, ...freed.slice(first).filter((_, k) => !members.includes(first + k))]);
}
/** Le repos d'un superset est commun à ses exercices */
export const withRest = <T extends Linkable>(list: T[], at: number, rest: number): T[] => list.map((x, i) => (i === at || (x.ss && x.ss === list[at].ss) ? { ...x, rest } : x));
