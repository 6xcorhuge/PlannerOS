// Passer de Hevy à PlannerOS : copie les séances, les routines et les photos, sans rien effacer chez Hevy.
// On peut la relancer : elle ne reprend que ce qui manque ou a changé, et ne touche pas à ce qui a été corrigé ici.
import { addPhoto } from '@/lib/photos';
import { callHevy, hevyPhoto, type HevyRoutine, type HevyTemplate, type HevyWorkout, type Media } from '../hevy';
import { isHevy, readHevy } from '../hevyRead';
import { inferType } from '../plan';
import { useSportStore } from '../useSportStore';
import { autoLink, matchHevy, ownExo } from './hevyLink';
import { selectGone, selectLinks, selectRoutines, selectSessions, useGym } from './store';
import { tidy } from './superset';
import { DEFAULT_REST, DEFAULT_SETS, isGymType, MAX_REST, MAX_SETS, type GymSession, type Mode, type Routine, type SessionExo, type SetLog } from './types';

const safe = (id: string) => id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48);
/** Le même sur tous les appareils : deux copies ne font jamais deux séances. (le serveur range par année, à partir de 2026) */
const sidOf = (w: HevyWorkout) => { const d = new Date(w.start_time).toISOString().slice(0, 10).replace(/-/g, ''); return `${Math.max(2026, Number(d.slice(0, 4)))}${d.slice(4)}-h${safe(w.id)}`; };
const over = (s: GymSession, w: HevyWorkout) => Date.parse(s.start) < Date.parse(w.end_time) && Date.parse(w.start_time) < Date.parse(s.end);

interface Todo { add: HevyWorkout[]; /** déjà notées aussi ici : seules leurs photos manquent */ photosOnly: [GymSession, Media[]][] }
function todo(raw: HevyWorkout[]): Todo {
  const { items } = useGym.getState(), sessions = selectSessions(items), gone = new Set(selectGone(items));
  const byHevy = new Map(sessions.flatMap(s => (s.from ? [[s.from.id, s] as const] : []))), here = sessions.filter(s => !s.from);
  const out: Todo = { add: [], photosOnly: [] };
  for (const w of raw) {
    if (!isHevy(w) || gone.has(safe(w.id))) continue;
    const had = byHevy.get(w.id);
    if (had) { if (!had.from!.own && had.from!.at < w.updated_at) out.add.push(w); continue; }
    const twin = here.find(s => over(s, w));
    if (!twin) { out.add.push(w); continue; }
    const more = (w.media ?? []).filter(m => !twin.media?.some(x => x.url === m.url || x.src === m.url));
    if (more.length) out.photosOnly.push([twin, more]);
  }
  return out;
}
const wait = () => new Promise(r => setTimeout(r, 250));
const remote = (m: Media) => m.type !== 'video' && /^https?:/.test(m.url);

export interface MoveState { sessions: number; /** à copier */ left: number; photos: number; photosLeft: number }
/** Où on en est, sans rien faire */
export function moveState(raw: HevyWorkout[]): MoveState {
  const t = todo(raw), sessions = selectSessions(useGym.getState().items), waiting = t.add.flatMap(w => w.media ?? []).concat(t.photosOnly.flatMap(x => x[1])).filter(remote).length;
  const mine = sessions.flatMap(s => s.media ?? []).filter(m => remote(m) || m.src);
  return { sessions: raw.filter(isHevy).length, left: t.add.length + t.photosOnly.length, photos: mine.length + waiting, photosLeft: mine.filter(remote).length + waiting };
}

const modeOf = (sets: SetLog[]): Mode => (sets.length && sets.every(s => !s.reps && s.s) ? (sets.some(s => s.kg) ? 'load-time' : 'time') : 'reps');
const KINDS = ['warmup', 'dropset', 'failure'] as const;

function toSession(w: HevyWorkout, old: GymSession | undefined): GymSession {
  const { links, templates } = { links: selectLinks(useGym.getState().items), templates: useSportStore.getState().templates };
  const type = inferType(w), read = readHevy(w, links, templates);
  const exos = tidy(read.exercises.map((e): SessionExo => {
    const sets = e.sets.map((s): SetLog => {
      const t = KINDS.find(k => k === s.type);
      return { ...(s.weight_kg ? { kg: s.weight_kg } : {}), ...(s.reps != null ? { reps: s.reps } : {}), ...(s.duration_seconds ? { s: s.duration_seconds } : {}), ...(s.rpe != null ? { rpe: s.rpe } : {}), ...(s.distance_meters ? { m: s.distance_meters } : {}), ...(t ? { t } : {}) };
    });
    return { ex: e.exercise_template_id, name: e.title, mode: modeOf(sets), sets, ...(e.superset_id != null ? { ss: `h${e.superset_id}` } : {}), ...(e.hv ? { hv: e.hv } : {}), ...(e.notes ? { note: e.notes } : {}) };
  }));
  // Nouvelle version venue de Hevy : les photos déjà copiées le restent
  const media = w.media?.map((m): Media => old?.media?.find(x => x.src === m.url) ?? { type: m.type, url: m.url, ...(m.thumbnail_url ? { thumbnail_url: m.thumbnail_url } : {}) });
  return {
    id: old?.id ?? sidOf(w), type: isGymType(type) ? type : 'gym', start: new Date(w.start_time).toISOString(), end: new Date(w.end_time).toISOString(),
    title: w.title, exos, ...(w.description ? { note: w.description } : {}), ...(media?.length ? { media } : {}),
    from: { id: w.id, at: w.updated_at, ...(isGymType(type) ? {} : { as: type }) },
  };
}

/** Exercices sans équivalent : créés dans sa liste, avec leur nom de Hevy */
function createMissing(found: { id: string; title: string }[], templates: Record<string, HevyTemplate>) {
  const g = useGym.getState(), links = selectLinks(g.items), put: Record<string, unknown> = {};
  for (const { id, title } of found) {
    if (!id || links[id] || put[`hv:${id}`]) continue;
    const exo = matchHevy(title, g.items);
    Object.assign(put, exo ? { [`hv:${id}`]: { ex: exo.id, name: exo.name, title } } : ownExo(id, title || 'Exercice Hevy', templates[id]));
  }
  if (Object.keys(put).length) g.putAll(put);
}

function copyRoutines(list: HevyRoutine[]): number {
  const g = useGym.getState(), links = selectLinks(g.items), put: Record<string, Routine> = {};
  let order = Math.max(0, ...selectRoutines(g.items).map(r => r.order));
  for (const r of list) {
    const id = `h-${safe(r.id)}`;
    if (g.items[`rt:${id}`] || !r.exercises.length) continue; // déjà copiée, ou supprimée ici
    put[`rt:${id}`] = {
      id, name: r.title, order: ++order,
      items: tidy(r.exercises.flatMap(e => (links[e.exercise_template_id] ? [{
        ex: links[e.exercise_template_id].ex, sets: Math.min(MAX_SETS, e.sets || DEFAULT_SETS), rest: Math.min(MAX_REST, Math.round((e.rest ?? DEFAULT_REST) / 15) * 15),
        ...(e.superset_id != null ? { ss: `h${e.superset_id}` } : {}),
      }] : []))),
    };
  }
  if (Object.keys(put).length) g.putAll(put);
  return Object.keys(put).length;
}

export interface MoveStep { text: string; done: number; all: number }
export interface MoveResult { sessions: number; routines: number; photos: number; /** rien de grave : on peut relancer */ problems: string[] }

export async function copyFromHevy(code: string, onStep: (s: MoveStep) => void): Promise<MoveResult> {
  const problems: string[] = [];
  onStep({ text: 'Séances', done: 0, all: 1 });
  // Ce que l'autre appareil a déjà copié arrive d'abord, puis les dernières séances de Hevy
  await useGym.getState().sync(code);
  for (let i = 0; i < 240 && useSportStore.getState().syncing; i++) await wait();
  await useSportStore.getState().pull(code);
  const { raw, templates } = useSportStore.getState();
  autoLink(raw);
  const plan = todo(raw);
  createMissing(plan.add.flatMap(w => w.exercises.map(e => ({ id: e.exercise_template_id, title: e.title }))), templates);
  const old = new Map(selectSessions(useGym.getState().items).flatMap(s => (s.from ? [[s.from.id, s] as const] : [])));
  const sessions = plan.add.map(w => toSession(w, old.get(w.id)));
  const extra = plan.photosOnly.map(([s, more]): GymSession => ({ ...s, media: [...(s.media ?? []), ...more] }));
  const tooLong = useGym.getState().putAll(Object.fromEntries([...sessions, ...extra].map(s => [`se:${s.id}`, s])));
  if (tooLong.length) problems.push(`${tooLong.length} séance${tooLong.length > 1 ? 's' : ''} trop longue${tooLong.length > 1 ? 's' : ''}`);

  onStep({ text: 'Routines', done: 0, all: 1 });
  let routines = 0;
  try {
    const list = (await callHevy(code, 'routines')).routines ?? [];
    createMissing(list.flatMap(r => r.exercises.map(e => ({ id: e.exercise_template_id, title: e.title }))), templates);
    routines = copyRoutines(list);
  } catch { problems.push('routines non lues'); }

  const photos = await copyPhotos(code, onStep);
  if (photos.failed) problems.push(`${photos.failed} photo${photos.failed > 1 ? 's' : ''} non copiée${photos.failed > 1 ? 's' : ''}`);

  onStep({ text: 'Envoi à tes appareils', done: 0, all: 1 });
  // Une synchro peut déjà tourner : on attend la nôtre, qui emporte tout
  for (let i = 0; i < 240 && useGym.getState().syncing; i++) await wait();
  await useGym.getState().sync(code);
  const err = useGym.getState().syncError;
  if (err) problems.push('pas encore envoyé à tes autres appareils');
  return { sessions: sessions.length - tooLong.length, routines, photos: photos.done, problems };
}

/** Photos restées chez Hevy : lues, réduites, gardées ici. Une à une : on peut quitter, la suite reprendra */
async function copyPhotos(code: string, onStep: (s: MoveStep) => void) {
  const list = selectSessions(useGym.getState().items).reverse().flatMap(s => (s.media ?? []).filter(remote).map(m => ({ key: `se:${s.id}`, url: m.url })));
  let done = 0, failed = 0;
  for (const { key, url } of list) {
    onStep({ text: 'Photos', done: done + failed, all: list.length });
    try {
      const blob = await fetch(url).then(r => { if (!r.ok) throw new Error(); return r.blob(); }).catch(() => hevyPhoto(code, url));
      const ref = await addPhoto(blob), cur = useGym.getState().items[key];
      // Relue maintenant : la séance a pu être corrigée ou supprimée pendant la copie
      if (!cur || cur.deleted) continue;
      const s = cur.data as GymSession;
      useGym.getState().put(key, { ...s, media: s.media?.map(m => (m.url === url ? { type: 'image', url: ref, src: url } : m)) });
      done++;
    } catch { failed++; }
  }
  return { done, failed };
}
