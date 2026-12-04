// POST /api/prefs/sync : réglages partagés entre appareils (calendriers importés, choix par événement) — { code, changes?: Record<clé, élément> }
// Données du Budget partagées entre appareils : chaque élément (mouvement, plan du mois,
// catégories, cartes…) a sa propre date de modification ; la plus récente gagne.
// Les suppressions sont gardées sous forme { deleted: true } pour se propager.
import { handle, json, readJson } from '../_lib/push.js';
import { normalizeCode, spaceId } from '../_lib/space.js';
import { getStore } from '../_lib/store.js';

interface Item { updatedAt: number; deleted?: boolean; data?: unknown }
const key = (space: string) => `planneros:prefs:${space}`;
const MAX_ITEMS = 500;
const MAX_ITEM_SIZE = 20_000;

export const POST = handle(async (req) => {
  const body = (await readJson(req)) as { code?: unknown; changes?: unknown } | null;
  const code = normalizeCode(body?.code);
  if (!code) return json({ error: 'Active d’abord la synchro (Paramètres › Sauvegarde et synchro).' }, 400);
  const space = spaceId(code);
  const store = getStore();
  const current = (await store.hashGetAll<Item>(key(space))) ?? {};
  const changes = body?.changes && typeof body.changes === 'object' ? body.changes as Record<string, unknown> : {};
  const entries = Object.entries(changes).slice(0, MAX_ITEMS);
  const accepted: Record<string, Item> = {};
  for (const [id, raw] of entries) {
    if (!/^[a-z]+:[A-Za-z0-9_-]{1,64}$/.test(id) || !raw || typeof raw !== 'object') continue;
    const item = raw as Item;
    if (typeof item.updatedAt !== 'number' || JSON.stringify(item).length > MAX_ITEM_SIZE) continue;
    const prev = current[id];
    if (prev && prev.updatedAt >= item.updatedAt) continue; // une version plus récente est déjà en place
    accepted[id] = item.deleted ? { updatedAt: item.updatedAt, deleted: true } : { updatedAt: item.updatedAt, data: item.data };
  }
  if (Object.keys(accepted).length) await store.hashSet(key(space), accepted);
  return json({ items: { ...current, ...accepted } });
});
