// POST /api/sync : synchronise les tâches entre les appareils qui partagent
// un même code secret. Fusion tâche par tâche : la modification la plus
// récente l'emporte, suppressions comprises.
//
// Corps : { code, since, changes: [{ id, updatedAt, task | null }] }
// Réponse : { serverTime, records: [{ id, updatedAt, task | null }] } = tout ce
// que le serveur a reçu depuis `since` (heure serveur du dernier échange).
import { handle, json, readJson } from './_lib/push.js';
import { getStore, type SyncRecord } from './_lib/store.js';
import { spaceId } from './_lib/space.js';

const MAX_CHANGES = 3000;
const MAX_RECORDS = 5000;
const MAX_TASK_BYTES = 20_000;
// Marge pour deux échanges simultanés : une écriture commencée avant peut arriver après
const OVERLAP_MS = 10_000;
// Relecture complète au moins toutes les 15 min : rattrape une écriture qui n'aurait pas mis la version
// à jour (ancienne version de l'app sur la même base)
const FULL_READ_MS = 15 * 60_000;


interface Change {
  id: string;
  updatedAt: number;
  task: Record<string, unknown> | null;
}

function parseChanges(value: unknown): Change[] | null {
  if (!Array.isArray(value) || value.length > MAX_CHANGES) return null;
  const result: Change[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const { id, updatedAt, task } = item as Record<string, unknown>;
    if (typeof id !== 'string' || id.length === 0 || id.length > 100) return null;
    if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return null;
    if (task !== null) {
      if (!task || typeof task !== 'object' || (task as { id?: unknown }).id !== id) return null;
      if (JSON.stringify(task).length > MAX_TASK_BYTES) return null;
    }
    result.push({ id, updatedAt, task: task as Record<string, unknown> | null });
  }
  return result;
}

export const POST = handle(async (req) => {
  const data = (await readJson(req, 4_000_000)) as { code?: unknown; since?: unknown; changes?: unknown } | null;
  const code = typeof data?.code === 'string' ? data.code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  if (code.length < 16 || code.length > 64) return json({ error: 'Code de synchro invalide' }, 400);
  const since = typeof data?.since === 'number' && Number.isFinite(data.since) ? data.since : 0;
  const changes = parseChanges(data?.changes);
  if (!changes) return json({ error: 'Requête invalide' }, 400);

  const store = getStore();
  const space = spaceId(code);
  const serverTime = Date.now();

  // Rien de nouveau depuis le dernier échange de cet appareil : on ne lit que les tâches qu'il envoie,
  // pas tout l'espace (cas le plus fréquent : l'app ouverte interroge chaque minute).
  const version = await store.syncVersion(space);
  const upToDate = version !== null && version <= since - OVERLAP_MS && serverTime - since < FULL_READ_MS;
  const existing = upToDate ? await store.syncGetMany(space, changes.map(c => c.id)) : await store.syncGetAll(space);

  const accepted: Record<string, SyncRecord> = {};
  const rejected = new Set<string>(); // l'appareil a une version plus ancienne : on lui renvoie la bonne
  for (const change of changes) {
    const current = existing[change.id];
    if (current && current.updatedAt >= change.updatedAt) {
      if (current.updatedAt > change.updatedAt) rejected.add(change.id);
      continue;
    }
    accepted[change.id] = { updatedAt: change.updatedAt, receivedAt: serverTime, task: change.task };
  }

  const hasNew = Object.keys(accepted).length > 0;
  const count = !upToDate ? Object.keys(existing).length : hasNew ? await store.syncCount(space) : 0;
  if (count + Object.keys(accepted).length > MAX_RECORDS) {
    return json({ error: 'Trop de tâches dans cet espace de synchro' }, 413);
  }
  if (hasNew || !upToDate) await store.syncPut(space, accepted);
  // Espace créé avant les versions : on note la sienne une fois pour toutes
  if (version === null && !hasNew) {
    await store.syncTouch(space, Math.max(0, ...Object.values(existing).map(r => r.receivedAt)));
  }

  const merged = { ...existing, ...accepted };
  const records = Object.entries(merged)
    .filter(([id, r]) => (r.receivedAt > since - OVERLAP_MS || rejected.has(id)) && !(id in accepted))
    .map(([id, r]) => ({ id, updatedAt: r.updatedAt, task: r.task }));

  // Sans relecture complète, le repère de l'appareil n'avance pas : la prochaine relecture reprendra d'ici
  return json({ serverTime: upToDate ? since : serverTime, records });
});
