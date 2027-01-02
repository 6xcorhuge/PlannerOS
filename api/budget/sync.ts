// POST /api/budget/sync — { code, changes?: Record<clé, élément>, scope? }
// Données du Budget partagées entre appareils : chaque élément (mouvement, plan du mois,
// catégories, cartes…) a sa propre date de modification ; la plus récente gagne.
// Les suppressions sont gardées sous forme { deleted: true } pour se propager.
// Plusieurs rangements (scope) dans la même fonction, pour rester sous la limite Vercel de 12 :
// le budget, les préférences ('prefs'), la musculation ('sport', voir _lib/sportSync.ts) et les mesures
// d'Apple Santé ('sante', voir _lib/sante.ts ; le raccourci les dépose à /api/sante/<adresse>, redirigé ici).
import { handle, json, readJson } from '../_lib/push.js';
import { normalizeCode, spaceId } from '../_lib/space.js';
import { santeDrop, santeTake } from '../_lib/sante.js';
import { syncSport } from '../_lib/sportSync.js';
import { getStore } from '../_lib/store.js';
import { acceptItems, type Item } from '../_lib/items.js';

const key = (space: string, scope: string) => `planneros:${scope}:${space}`;

export const POST = handle(async (req) => {
  const url = new URL(req.url), drop = /\/api\/sante\/([^/]+)$/.exec(url.pathname)?.[1] ?? url.searchParams.get('sante');
  if (drop !== null) return santeDrop(req, drop);
  const body = (await readJson(req, 4_000_000)) as { code?: unknown; changes?: unknown; scope?: unknown; sport?: unknown; since?: unknown; from?: unknown; done?: unknown; off?: unknown } | null;
  const code = normalizeCode(body?.code);
  if (!code) return json({ error: 'Active d’abord la synchro (Paramètres › Sauvegarde et synchro).' }, 400);
  const scope = body?.scope ?? 'budget';
  if (scope === 'sport') return json(await syncSport(spaceId(code), body ?? {}));
  if (scope === 'sante') return json(await santeTake(code, body ?? {}));
  // Un rangement inconnu (app plus récente que le serveur) ne doit jamais finir dans le budget
  if (scope !== 'budget' && scope !== 'prefs') return json({ error: 'Synchro inconnue de ce serveur' }, 400);
  const space = spaceId(code);
  const store = getStore();
  const current = (await store.hashGetAll<Item>(key(space, scope))) ?? {};
  const accepted = acceptItems(body?.changes, id => current[id]?.updatedAt);
  if (Object.keys(accepted).length) await store.hashSet(key(space, scope), accepted);
  return json({ items: { ...current, ...accepted } });
});
