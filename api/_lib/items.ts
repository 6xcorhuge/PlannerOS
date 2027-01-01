// Éléments synchronisés (budget, préférences, musculation) : tout ce qui arrive est vérifié ici.
export interface Item { updatedAt: number; deleted?: boolean; data?: unknown }

const MAX_ITEMS = 500;
const MAX_ITEM_SIZE = 20_000;

/** Éléments valides et plus récents que ceux en place. `current` donne la date de la version en place. */
export function acceptItems(changes: unknown, current: (id: string) => number | undefined): Record<string, Item> {
  const accepted: Record<string, Item> = {};
  for (const [id, raw] of Object.entries(changes && typeof changes === 'object' ? changes as Record<string, unknown> : {}).slice(0, MAX_ITEMS)) {
    if (!/^[a-z]+:[A-Za-z0-9_-]{1,64}$/.test(id) || !raw || typeof raw !== 'object') continue;
    const item = raw as Item;
    if (typeof item.updatedAt !== 'number' || JSON.stringify(item).length > MAX_ITEM_SIZE) continue;
    const prev = current(id);
    if (prev !== undefined && prev >= item.updatedAt) continue; // une version plus récente est déjà en place
    accepted[id] = item.deleted ? { updatedAt: item.updatedAt, deleted: true } : { updatedAt: item.updatedAt, data: item.data };
  }
  return accepted;
}
