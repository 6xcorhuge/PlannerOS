// POST /api/calendar/feed : crée, régénère ou désactive l'adresse d'abonnement
// calendrier (lecture seule) d'un espace de synchro.
// Corps : { code, action: 'status' | 'get' | 'rotate' | 'disable' } → { token | null }
// status : renvoie l'adresse existante sans en créer.
// Le jeton est aléatoire et distinct du code de synchro : il permet de LIRE
// les tâches, jamais de les modifier, et peut être régénéré s'il a fuité.
import { randomBytes } from 'node:crypto';
import { handle, json, readJson } from '../_lib/push.js';
import { getStore } from '../_lib/store.js';
import { normalizeCode, spaceId } from '../_lib/space.js';

export const POST = handle(async (req) => {
  const data = (await readJson(req)) as { code?: unknown; action?: unknown } | null;
  const code = normalizeCode(data?.code);
  if (!code) return json({ error: 'Code de synchro invalide' }, 400);
  const action = ['status', 'rotate', 'disable'].includes(data?.action as string) ? (data?.action as string) : 'get';

  const store = getStore();
  const space = spaceId(code);

  if (action === 'disable') {
    await store.feedSet(space, null);
    return json({ token: null });
  }

  const existing = await store.feedGetToken(space);
  if (action === 'status') return json({ token: existing });
  if (existing && action === 'get') {
    await store.feedSet(space, existing); // prolonge la durée de vie
    return json({ token: existing });
  }

  const token = randomBytes(18).toString('base64url');
  await store.feedSet(space, token);
  return json({ token });
});
