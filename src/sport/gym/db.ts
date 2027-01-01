// Base locale de la musculation, à part de celle des tâches (lib/db.ts) : si on revient à une version de l'app
// d'avant, sa base s'ouvre comme si de rien n'était, et celle-ci attend intacte.
import Dexie, { type Table } from 'dexie';
import type { Item } from './types';

/** dirty : pas encore envoyé aux autres appareils */
export interface Row extends Item { key: string; dirty?: 1 }

class GymDB extends Dexie {
  items!: Table<Row, string>;
  meta!: Table<{ id: string; value: unknown }, string>;
  constructor() {
    super('PlannerOS-Sport');
    this.version(1).stores({ items: 'key', meta: 'id' });
  }
}
export const gymDb = new GymDB();
