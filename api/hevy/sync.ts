// POST /api/hevy/sync — { code, action: 'status' | 'connect' | 'disconnect' | 'pull', apiKey? }
// pull : récupère les nouveautés chez Hevy puis renvoie toutes les séances.
import { handle, json, readJson } from '../_lib/push.js';
import { normalizeCode, spaceId } from '../_lib/space.js';
import { connect, disconnect, getPlan, HevyError, listTemplates, listWorkouts, pull, savePlan, status } from '../_lib/hevy.js';

export const POST = handle(async (req) => {
  const data = (await readJson(req)) as { code?: unknown; action?: unknown; apiKey?: unknown; plan?: unknown } | null;
  const code = normalizeCode(data?.code);
  if (!code) return json({ error: 'Active d’abord la synchro (Paramètres › Sauvegarde et synchro).' }, 400);
  const space = spaceId(code);
  try {
    switch (data?.action) {
      case 'connect': {
        const apiKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : '';
        if (!/^[A-Za-z0-9_-]{16,128}$/.test(apiKey)) return json({ error: 'Clé API Hevy invalide' }, 400);
        const origin = new URL(req.url).origin;
        const r = await connect(space, apiKey, origin);
        return json({ ...r, workouts: await listWorkouts(space), templates: await listTemplates(space) });
      }
      case 'disconnect':
        await disconnect(space);
        return json({ connected: false });
      case 'pull': {
        const r = await pull(space);
        if (!r.connected) return json({ connected: false, workouts: [] });
        return json({ connected: true, changed: r.changed, workouts: await listWorkouts(space), templates: await listTemplates(space), plan: await getPlan(space) });
      }
      case 'plan':
        return json({ plan: await getPlan(space) });
      case 'plan-save': {
        const plan = data.plan;
        if (!plan || typeof plan !== 'object' || JSON.stringify(plan).length > 50_000) return json({ error: 'Planning invalide' }, 400);
        return json({ plan: await savePlan(space, plan as Record<string, unknown>) });
      }
      default:
        return json(await status(space));
    }
  } catch (err) {
    if (err instanceof HevyError) return json({ error: err.message }, err.status === 401 ? 400 : 502);
    throw err;
  }
});
