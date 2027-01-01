// Textes d'une routine : total, séries et récup d'un exercice.
import { plural, restText } from '@/sport/gym/calc';
import type { SupersetPlace } from '@/sport/gym/superset';
import type { RoutineItem } from '@/sport/gym/types';

export const totalSets = (items: RoutineItem[]) => items.reduce((a, x) => a + x.sets, 0);
export const routineTotal = (items: RoutineItem[]) => `${plural(items.length, 'exercice')} · ${plural(totalSets(items), 'série')}`;
/** place : dans un superset, seul le dernier exercice porte la récup, celle de la fin du tour */
export const itemLine = (x: RoutineItem, place?: SupersetPlace | null) => (place && !place.last ? plural(x.sets, 'série') : `${plural(x.sets, 'série')} · ${x.rest ? `${restText(x.rest)} de récup` : 'sans récup'}`);
