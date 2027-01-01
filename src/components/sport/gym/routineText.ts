// Textes d'une routine : total, séries et récup d'un exercice.
import { plural, restText } from '@/sport/gym/calc';
import type { RoutineItem } from '@/sport/gym/types';

export const totalSets = (items: RoutineItem[]) => items.reduce((a, x) => a + x.sets, 0);
export const routineTotal = (items: RoutineItem[]) => `${plural(items.length, 'exercice')} · ${plural(totalSets(items), 'série')}`;
export const itemLine = (x: RoutineItem) => `${plural(x.sets, 'série')} · ${x.rest ? `${restText(x.rest)} de récup` : 'sans récup'}`;
