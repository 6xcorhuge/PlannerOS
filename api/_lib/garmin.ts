// Intégration Garmin Connect (API personnelle) : la clé personnelle sert à obtenir un jeton
// valable 24 h ; on va chercher les activités (pas de notification de la part de Garmin).
import { getStore } from './store.js';
import type { HevyWorkout } from './hevy.js';

const BASE = process.env.GARMIN_API_BASE ?? 'https://personal.connectapi.garmin.com';
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';

interface GarminAccount { apiKey: string; token: string | null; tokenExp: number; since: string; connectedAt: number }

const k = {
  account: (space: string) => `planneros:garmin:acct:${space}`,
  workouts: (space: string) => `planneros:garmin:w:${space}`,
};

export class GarminError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

/** Renforcement musculaire : déjà suivi dans Hevy, on ne le double pas */
const SKIPPED = /strength|indoor_cardio|hiit|breathwork|meditation/;

async function getToken(acct: GarminAccount): Promise<GarminAccount> {
  if (acct.token && acct.tokenExp > Date.now()) return acct;
  const res = await fetch(`${BASE}${TOKEN_PATH}`, {
    method: 'POST',
    headers: { Authorization: `ApiKey ${acct.apiKey}`, Accept: '*/*' },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401 || res.status === 403) throw new GarminError('Clé Garmin refusée ou expirée : crée-en une nouvelle.', 401);
  if (!res.ok) throw new GarminError(`Garmin (jeton) a répondu ${res.status}`);
  // Réponse : le jeton (JWT) en texte brut ; sa date d'expiration est dans le champ « exp »
  const token = (await res.text()).trim().replace(/^"|"$/g, '');
  if (!token) throw new GarminError('Garmin n\'a pas renvoyé de jeton');
  let expMs = Date.now() + 23 * 3600_000;
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { exp?: number };
    if (payload.exp) expMs = payload.exp * 1000;
  } catch { /* pas un JWT lisible : 23 h par défaut */ }
  // Renouvelé une heure avant l'expiration, comme le client officiel de Garmin
  return { ...acct, token, tokenExp: expMs - 3600_000 };
}

async function garmin<T>(acct: GarminAccount, path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${acct.token}`, accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401 || res.status === 403) throw new GarminError('Accès Garmin refusé', 401);
  if (!res.ok) throw new GarminError(`Garmin a répondu ${res.status} sur ${path.split('?')[0]}`);
  return (await res.json()) as T;
}

interface GarminActivity {
  activityId: number; activityName?: string; startTimeGMT?: string; startTimeLocal?: string; beginTimestamp?: number;
  duration?: number; elapsedDuration?: number; movingDuration?: number; distance?: number;
  averageHR?: number; maxHR?: number; calories?: number; elevationGain?: number; averageSpeed?: number;
  activityType?: { typeKey?: string }; description?: string | null;
}

function toWorkout(a: GarminActivity): HevyWorkout | null {
  const type = a.activityType?.typeKey ?? 'other';
  if (SKIPPED.test(type)) return null;
  const startMs = a.beginTimestamp ?? (a.startTimeGMT ? Date.parse(`${a.startTimeGMT.replace(' ', 'T')}Z`) : NaN);
  if (!Number.isFinite(startMs)) return null;
  const dur = a.elapsedDuration ?? a.duration ?? 0;
  return {
    id: `g-${a.activityId}`,
    title: a.activityName || 'Activité Garmin',
    description: a.description ?? null,
    start_time: new Date(startMs).toISOString(),
    end_time: new Date(startMs + dur * 1000).toISOString(),
    updated_at: new Date().toISOString(),
    exercises: [],
    garmin: {
      type, distance: a.distance ?? null, duration: dur, movingDuration: a.movingDuration ?? null,
      avgHr: a.averageHR ?? null, maxHr: a.maxHR ?? null, calories: a.calories ?? null,
      elevationGain: a.elevationGain ?? null, avgSpeed: a.averageSpeed ?? null,
    },
  };
}

const day = (d: Date) => d.toISOString().slice(0, 10);

async function fetchActivities(acct: GarminAccount, from: Date) {
  const out: Record<string, HevyWorkout> = {};
  for (let start = 0; start < 500; start += 50) {
    const list = await garmin<GarminActivity[]>(acct,
      `/activitylist-service/activities/search/activities?start=${start}&limit=50&startDate=${day(from)}&endDate=${day(new Date(Date.now() + 86_400_000))}`);
    for (const a of Array.isArray(list) ? list : []) {
      const w = toWorkout(a);
      if (w) out[w.id] = w;
    }
    if (!Array.isArray(list) || list.length < 50) break;
  }
  return out;
}

export async function garminConnect(space: string, apiKey: string) {
  const store = getStore();
  let acct: GarminAccount = { apiKey, token: null, tokenExp: 0, since: new Date().toISOString(), connectedAt: Date.now() };
  acct = await getToken(acct);
  const all = await fetchActivities(acct, new Date(Date.now() - 365 * 86_400_000));
  await store.kvSet(k.account(space), acct);
  await store.kvDel(k.workouts(space));
  await store.hashSet(k.workouts(space), all);
  return { count: Object.keys(all).length };
}

export async function garminDisconnect(space: string) {
  const store = getStore();
  await store.kvDel(k.account(space));
  await store.kvDel(k.workouts(space));
}

/** Nouvelles activités depuis la dernière fois (on relit 3 jours pour attraper les modifications) */
export async function garminPull(space: string) {
  const store = getStore();
  let acct = await store.kvGet<GarminAccount>(k.account(space));
  if (!acct) return { connected: false, changed: 0 };
  acct = await getToken(acct);
  const from = new Date(Date.parse(acct.since) - 3 * 86_400_000);
  const startedAt = new Date().toISOString();
  const found = await fetchActivities(acct, from);
  await store.hashSet(k.workouts(space), found);
  await store.kvSet(k.account(space), { ...acct, since: startedAt });
  return { connected: true, changed: Object.keys(found).length };
}

export async function garminStatus(space: string) {
  const acct = await getStore().kvGet<GarminAccount>(k.account(space));
  return acct ? { connected: true, connectedAt: acct.connectedAt } : { connected: false };
}

export async function garminWorkouts(space: string) {
  return Object.values(await getStore().hashGetAll<HevyWorkout>(k.workouts(space)));
}
