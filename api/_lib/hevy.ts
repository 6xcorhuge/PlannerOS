// Intégration Hevy (API publique, réservée à Hevy Pro) : clé stockée côté serveur
// par espace de synchro, séances copiées dans Redis pour tous les appareils.
import { randomBytes } from 'node:crypto';
import { getStore } from './store.js';

const API = process.env.HEVY_API_BASE ?? 'https://api.hevyapp.com/v1';

export interface HevySet {
  index: number;
  type: string;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe: number | null;
}
export interface HevyWorkout {
  id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  updated_at: string;
  exercises: { index: number; title: string; notes: string | null; exercise_template_id: string; sets: HevySet[] }[];
}
interface HevyAccount { apiKey: string; token: string; since: string; connectedAt: number; userName?: string }

const k = {
  account: (space: string) => `planneros:hevy:acct:${space}`,
  token: (token: string) => `planneros:hevy:tok:${token}`,
  workouts: (space: string) => `planneros:hevy:w:${space}`,
};

export class HevyError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

async function hevy<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { 'api-key': apiKey, accept: 'application/json', 'content-type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401 || res.status === 403) throw new HevyError('Clé Hevy refusée : vérifie-la (Hevy Pro requis).', 401);
  if (!res.ok) throw new HevyError(`Hevy a répondu ${res.status}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

/** Garde seulement ce dont PlannerOS a besoin */
function slim(w: HevyWorkout): HevyWorkout {
  return {
    id: w.id, title: w.title, description: w.description ?? null,
    start_time: w.start_time, end_time: w.end_time, updated_at: w.updated_at,
    exercises: (w.exercises ?? []).map(e => ({
      index: e.index, title: e.title, notes: e.notes ?? null, exercise_template_id: e.exercise_template_id,
      sets: (e.sets ?? []).map(s => ({
        index: s.index, type: s.type, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null,
        distance_meters: s.distance_meters ?? null, duration_seconds: s.duration_seconds ?? null, rpe: s.rpe ?? null,
      })),
    })),
  };
}

export async function connect(space: string, apiKey: string, webhookBase: string) {
  const store = getStore();
  const info = await hevy<{ data?: { name?: string } }>(apiKey, '/user/info');

  // Historique complet (10 séances par page, maximum de l'API)
  const all: Record<string, HevyWorkout> = {};
  for (let page = 1; page <= 100; page++) {
    const r = await hevy<{ page_count: number; workouts: HevyWorkout[] }>(apiKey, `/workouts?page=${page}&pageSize=10`);
    for (const w of r.workouts ?? []) all[w.id] = slim(w);
    if (page >= (r.page_count ?? 1)) break;
  }

  const old = await store.kvGet<HevyAccount>(k.account(space));
  if (old?.token) await store.kvDel(k.token(old.token));
  const token = randomBytes(24).toString('base64url');
  const account: HevyAccount = {
    apiKey, token, since: new Date().toISOString(), connectedAt: Date.now(), userName: info?.data?.name,
  };
  await store.kvSet(k.account(space), account);
  await store.kvSet(k.token(token), space);
  await store.kvDel(k.workouts(space));
  await store.hashSet(k.workouts(space), all);

  // Notification instantanée de Hevy à chaque séance (si l'API l'accepte)
  let webhook = false;
  try {
    await hevy(apiKey, '/webhook-subscription', {
      method: 'POST',
      body: JSON.stringify({ webhook: { url: `${webhookBase}/api/hevy/webhook`, authToken: token } }),
    });
    webhook = true;
  } catch { /* la synchro à l'ouverture de l'app prend le relais */ }

  return { count: Object.keys(all).length, userName: account.userName ?? null, webhook };
}

export async function disconnect(space: string) {
  const store = getStore();
  const acct = await store.kvGet<HevyAccount>(k.account(space));
  if (acct) {
    try { await hevy(acct.apiKey, '/webhook-subscription', { method: 'DELETE' }); } catch { /* ignore */ }
    await store.kvDel(k.token(acct.token));
  }
  await store.kvDel(k.account(space));
  await store.kvDel(k.workouts(space));
}

/** Récupère les séances créées, modifiées ou supprimées depuis la dernière fois */
export async function pull(space: string) {
  const store = getStore();
  const acct = await store.kvGet<HevyAccount>(k.account(space));
  if (!acct) return { connected: false as const };
  const startedAt = new Date().toISOString();
  const updated: Record<string, HevyWorkout> = {};
  const deleted: string[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await hevy<{ page_count: number; events: ({ type: 'updated'; workout: HevyWorkout } | { type: 'deleted'; id: string })[] }>(
      acct.apiKey, `/workouts/events?page=${page}&pageSize=10&since=${encodeURIComponent(acct.since)}`);
    for (const e of r.events ?? []) {
      if (e.type === 'updated') updated[e.workout.id] = slim(e.workout);
      else if (e.type === 'deleted') deleted.push(e.id);
    }
    if (page >= (r.page_count ?? 1)) break;
  }
  await store.hashSet(k.workouts(space), updated);
  await store.hashDel(k.workouts(space), deleted);
  await store.kvSet(k.account(space), { ...acct, since: startedAt });
  return { connected: true as const, changed: Object.keys(updated).length + deleted.length };
}

export async function status(space: string) {
  const acct = await getStore().kvGet<HevyAccount>(k.account(space));
  return acct ? { connected: true, userName: acct.userName ?? null, connectedAt: acct.connectedAt } : { connected: false };
}

export async function listWorkouts(space: string) {
  return Object.values(await getStore().hashGetAll<HevyWorkout>(k.workouts(space)));
}

export async function spaceForToken(token: string) {
  return getStore().kvGet<string>(k.token(token));
}
