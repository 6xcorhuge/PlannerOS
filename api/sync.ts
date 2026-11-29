// POST /api/sync : synchronise les tâches entre les appareils qui partagent
// un même code secret. Fusion tâche par tâche : la modification la plus
// récente l'emporte, suppressions comprises.
//
// Corps : { code, since, changes: [{ id, updatedAt, task | null }] }
// Réponse : { serverTime, records: [{ id, updatedAt, task | null }] } = tout ce
// que le serveur a reçu depuis `since` (heure serveur du dernier échange).
import { createHash } from 'node:crypto';
import { handle, json, readJson } from './_lib/push.js';
import { getStore, type SyncRecord } from './_lib/store.js';

const MAX_CHANGES = 3000;
const MAX_RECORDS = 5000;
const MAX_TASK_BYTES = 20_000;

function spaceId(code: string): string {
  // Le code n'est jamais stocké en clair
  return createHash('sha256').update(`planneros-sync:${code}`).digest('hex').slice(0, 40);
}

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
  const existing = await store.syncGetAll(space);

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

  if (Object.keys(existing).length + Object.keys(accepted).length > MAX_RECORDS) {
    return json({ error: 'Trop de tâches dans cet espace de synchro' }, 413);
  }
  await store.syncPut(space, accepted);

  const merged = { ...existing, ...accepted };
  const records = Object.entries(merged)
    .filter(([id, r]) => (r.receivedAt > since || rejected.has(id)) && !(id in accepted))
    .map(([id, r]) => ({ id, updatedAt: r.updatedAt, task: r.task }));

  return json({ serverTime, records, total: Object.keys(merged).length });
});
