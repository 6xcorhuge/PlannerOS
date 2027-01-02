// Relier les exercices de Hevy à ceux de PlannerOS. Les noms sûrs se relient tout seuls ; les autres attendent un choix.
import type { HevyTemplate, HevyWorkout } from '../hevy';
import { isHevy, type HevyLink, type HevyLinks } from '../hevyRead';
import { useSportStore } from '../useSportStore';
import { allExos, exoById, fold, otherZones, zoneOf } from './catalog';
import { HEVY_NAMES } from './hevyNames';
import { selectLinks, selectSessions, useGym } from './store';
import type { CustomExo, Exo, GymSession, Items } from './types';

/** « Bench Press (Barbell) » et « bench press barbell » : pareil */
const flat = (s: string) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
/** Mêmes mots dans un autre ordre, sans pluriel : « Pull-Ups, Weighted » */
const bag = (s: string) => flat(s).split(' ').map(w => w.replace(/(?<=[a-z]{3})s$/, '')).sort().join(' ');

let table: Map<string, string> | null = null;
function names() {
  if (table) return table;
  const t = new Map<string, string>(), twice = new Set<string>();
  const add = (k: string, id: string) => { const had = t.get(k); if (had && had !== id) twice.add(k); else t.set(k, id); };
  for (const [n, id] of HEVY_NAMES) { add(flat(n), id); add(`~${bag(n)}`, id); }
  // Deux exercices possibles : on ne choisit pas à sa place
  for (const k of twice) t.delete(k);
  return (table = t);
}
/** L'exercice sûr pour ce nom (anglais, français ou ancien nom) ; null : à la personne de dire */
export function matchHevy(title: string, items: Items): Exo | null {
  const id = names().get(flat(title)) ?? names().get(`~${bag(title)}`);
  if (id) return exoById(items, id);
  const f = flat(title), same = allExos(items).filter(e => flat(e.name) === f || e.olds.split('|').some(o => o && flat(o) === f));
  return same.length === 1 ? same[0] : null;
}

export interface HevyExo { id: string; title: string; /** séances où il apparaît */ count: number; link: HevyLink | null }
/** Exercices rencontrés dans Hevy, ceux qui attendent un choix d'abord, puis les plus faits */
export function hevyExos(raw: HevyWorkout[], sessions: GymSession[], links: HevyLinks): HevyExo[] {
  const map = new Map<string, HevyExo>();
  const see = (id: string, title: string) => { const x = map.get(id) ?? { id, title, count: 0, link: links[id] ?? null }; x.count++; map.set(id, x); };
  const copied = new Set(sessions.flatMap(s => s.from?.id ?? []));
  for (const s of sessions) for (const id of new Set(s.exos.flatMap(e => e.hv ?? []))) see(id, links[id]?.title ?? s.exos.find(e => e.hv === id)!.name);
  for (const w of raw) if (isHevy(w) && !copied.has(w.id)) for (const e of new Map(w.exercises.map(e => [e.exercise_template_id, e])).values()) if (e.exercise_template_id) see(e.exercise_template_id, e.title);
  return [...map.values()].sort((a, b) => Number(isLoose(b)) - Number(isLoose(a)) || b.count - a.count || a.title.localeCompare(b.title));
}
/** Pas encore relié à un exercice de la liste (ou créé tel quel pendant la copie) */
export const isLoose = (x: Pick<HevyExo, 'id' | 'link'>) => !x.link || x.link.ex === ownId(x.id);
const ownId = (hevyId: string) => `x-h${hevyId.replace(/[^A-Za-z0-9_-]/g, '')}`.slice(0, 60);

/** Relie tout ce qui est sûr. Appelé à l'ouverture de l'onglet Sport et quand des séances arrivent */
export function autoLink(raw = useSportStore.getState().raw) {
  const { items, putAll, loaded } = useGym.getState();
  if (!loaded) return;
  const put: Record<string, HevyLink> = {};
  for (const x of hevyExos(raw, [], selectLinks(items))) {
    if (x.link || items[`hv:${x.id}`]) continue;
    const exo = matchHevy(x.title, items);
    if (exo) put[`hv:${x.id}`] = { ex: exo.id, name: exo.name, title: x.title };
  }
  if (Object.keys(put).length) putAll(put);
}

/** Exercice introuvable dans la liste : on le crée tel quel, avec les muscles donnés par Hevy. Renvoie ce qu'il faut écrire */
export function ownExo(id: string, title: string, t: HevyTemplate | undefined): Record<string, unknown> {
  const ex = ownId(id), zone = zoneOf(t?.primary);
  const c: CustomExo = { id: ex, name: title, zone, others: otherZones(t?.secondary ?? [], zone), mode: /duration/.test(t?.type ?? '') ? 'time' : 'reps' };
  return { [`ex:${ex}`]: c, [`hv:${id}`]: { ex, name: title, title } satisfies HevyLink };
}

/** La personne choisit : l'historique suit, y compris les séances déjà copiées et les routines venues de Hevy */
export function relink(id: string, title: string, exo: Pick<Exo, 'id' | 'name'>) {
  const g = useGym.getState(), old = selectLinks(g.items)[id];
  const out: Record<string, unknown> = { [`hv:${id}`]: { ex: exo.id, name: exo.name, title } satisfies HevyLink };
  for (const s of selectSessions(g.items)) {
    if (s.exos.some(e => e.hv === id)) out[`se:${s.id}`] = { ...s, exos: s.exos.map(e => (e.hv === id ? { ...e, ex: exo.id, name: exo.name } : e)) };
  }
  // L'exercice créé pendant la copie ne sert plus : il quitte la liste, et ses routines passent au nouveau
  if (old && old.ex === ownId(id) && old.ex !== exo.id) {
    for (const [k, v] of Object.entries(g.items)) {
      const r = k.startsWith('rt:') && !v.deleted ? (v.data as { items: { ex: string }[] }) : null;
      if (r?.items.some(i => i.ex === old.ex)) out[k] = { ...r, items: r.items.map(i => (i.ex === old.ex ? { ...i, ex: exo.id } : i)) };
    }
    const mine = g.items[`ex:${old.ex}`];
    if (mine?.data) out[`ex:${old.ex}`] = { ...(mine.data as object), hidden: true };
  }
  g.putAll(out);
}
