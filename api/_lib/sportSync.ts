// Synchro de la musculation (routines, séances, mesures) : même règle que le budget, la version la plus récente gagne.
// Les séances s'accumulent pendant des années : elles sont rangées par année, et l'appareil dit `since` (heure
// serveur de son dernier échange) pour ne recevoir que le nouveau. Rien de neuf : une seule lecture.
import { acceptItems, type Item } from './items.js';
import { getStore, type SyncRecord } from './store.js';

/** Marge pour deux échanges simultanés : une écriture commencée avant peut arriver après */
const OVERLAP_MS = 10_000;
const FIRST_YEAR = 2026;
/** Au-delà, la suite part dans une autre réponse (Vercel : 4,5 Mo au plus) */
const MAX_REPLY = 2_500_000;

/** Les vignettes des photos pèsent lourd : réparties en seize, pour ne relire que les nouvelles */
const PHOTO_GROUPS = Array.from({ length: 16 }, (_, i) => `ph${i}`);
/** « se:20270105-… » → 2027 ; une photo → ph0 à ph15 ; tout le reste ensemble */
const groupOf = (id: string) => (id.startsWith('ph:') ? PHOTO_GROUPS[id.charCodeAt(id.length - 1) % 16] : /^se:(20\d\d)\d{4}-/.exec(id)?.[1] ?? 'base');
const toItem = (r: SyncRecord): Item => (r.task === null ? { updatedAt: r.updatedAt, deleted: true } : { updatedAt: r.updatedAt, data: r.task.data });

export async function syncSport(space: string, body: { sport?: unknown; since?: unknown; from?: unknown }) {
  const store = getStore();
  const all = `${space}:sport`, place = (g: string) => `${all}:${g}`;
  const since = typeof body.since === 'number' && Number.isFinite(body.since) ? body.since : 0;
  const serverTime = Date.now();

  // Ce que l'appareil envoie, comparé aux versions en place
  const sent = body.sport && typeof body.sport === 'object' ? body.sport as Record<string, unknown> : {};
  const byGroup = new Map<string, string[]>();
  for (const id of Object.keys(sent).slice(0, 500)) byGroup.set(groupOf(id), [...(byGroup.get(groupOf(id)) ?? []), id]);
  const current: Record<string, SyncRecord> = {};
  for (const [g, ids] of byGroup) Object.assign(current, await store.syncGetMany(place(g), ids));
  const accepted = acceptItems(sent, id => current[id]?.updatedAt);

  // Les anciennes versions reçues sont corrigées tout de suite : l'appareil reçoit la bonne
  const items: Record<string, Item> = {};
  for (const [id, r] of Object.entries(current)) if (!accepted[id]) items[id] = toItem(r);

  const version = await store.syncVersion(all);
  let next: string | undefined;
  if (since === 0 || version === null || version > since - OVERLAP_MS) {
    const years = Array.from({ length: new Date(serverTime).getUTCFullYear() + 2 - FIRST_YEAR }, (_, i) => String(FIRST_YEAR + i)).reverse();
    const groups = ['base', ...years, ...PHOTO_GROUPS];
    let size = 0;
    for (const g of groups.slice(Math.max(0, groups.indexOf(String(body.from ?? 'base'))))) {
      const v = await store.syncVersion(place(g));
      if (v === null || (since > 0 && v <= since - OVERLAP_MS)) continue;
      if (size > MAX_REPLY) { next = g; break; }
      const records = await store.syncGetAll(place(g));
      for (const [id, r] of Object.entries(records)) {
        if (accepted[id] || (since > 0 && r.receivedAt <= since - OVERLAP_MS)) continue;
        items[id] = toItem(r);
        if (since > 0) size += JSON.stringify(r).length;
      }
      // Relecture complète : l'oubli au bout d'un an repart de maintenant, sinon les vieilles années s'effaceraient
      if (since === 0) { size += JSON.stringify(records).length; await store.syncPut(place(g), {}); }
    }
  }

  const put = new Map<string, Record<string, SyncRecord>>();
  for (const [id, item] of Object.entries(accepted)) {
    const g = groupOf(id);
    put.set(g, { ...(put.get(g) ?? {}), [id]: { updatedAt: item.updatedAt, receivedAt: serverTime, task: item.deleted ? null : { data: item.data } } });
  }
  for (const [g, records] of put) await store.syncPut(place(g), records);
  // En dernier : un autre appareil qui lirait entre les deux relira au prochain passage
  if (put.size) await store.syncTouch(all, serverTime);
  return { scope: 'sport', serverTime, items, ...(next ? { next } : {}) };
}
