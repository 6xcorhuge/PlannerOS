// POST /api/push/hold : l'app est ouverte et se charge d'afficher un rappel elle-même.
// Corps : { endpoint, hold: [{ id, fireAt }], seen: [{ id, fireAt }] }
// hold : bientôt dû, le serveur laisse 2 min à l'app. seen : affiché, le serveur ne l'envoie plus.
// Si l'app se ferme entre les deux, personne n'a dit « seen » : le serveur l'envoie, avec 2 min de retard.
import { handle, json, readJson, subscriptionId } from '../push.js';
import { getStore, sentKey } from '../store.js';

const GRACE_MS = 2 * 60_000;
const AHEAD_MS = 5 * 60_000;

function items(v: unknown): { id: string; fireAt: number }[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 20).filter((x): x is { id: string; fireAt: number } =>
    !!x && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 200 && typeof x.fireAt === 'number' && Number.isFinite(x.fireAt));
}

export const POST = handle(async (req) => {
  const data = (await readJson(req, 20_000)) as { endpoint?: unknown; hold?: unknown; seen?: unknown } | null;
  if (typeof data?.endpoint !== 'string') return json({ error: 'Requête invalide' }, 400);
  const store = getStore();
  const subId = subscriptionId(data.endpoint);
  if (!(await store.getSubscription(subId))) return json({ error: 'Appareil inconnu' }, 404);
  const now = Date.now();
  for (const r of items(data.hold)) if (Math.abs(r.fireAt - now) <= AHEAD_MS) await store.holdReminder(subId, r.id, r.fireAt + GRACE_MS);
  const seen = items(data.seen);
  await store.sentAdd(subId, seen.map(sentKey), now);
  for (const r of seen) await store.dropReminder(subId, r.id);
  return json({ ok: true });
});
