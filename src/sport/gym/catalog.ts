// Le catalogue : 398 exercices livrés avec l'app, plus ceux de la personne. Chargé avec l'onglet Sport (pas au démarrage).
import type { HevyTemplate } from '../hevy';
import { MUSCLE_GROUPS } from '../progress';
import { ROWS } from './catalog.data';
import { ZONES, type CustomExo, type Exo, type Item, type Items, type Mode, type Zone } from './types';

const MUSCLES: Record<string, string> = {
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Avant-bras', lats: 'Grand dorsal', upper_back: 'Haut du dos', lower_back: 'Bas du dos',
  traps: 'Trapèzes', abdominals: 'Abdominaux', chest: 'Pectoraux', shoulders: 'Épaules', neck: 'Cou', quadriceps: 'Quadriceps',
  hamstrings: 'Ischio-jambiers', glutes: 'Fessiers', calves: 'Mollets', adductors: 'Adducteurs', abductors: 'Abducteurs',
};
const isZone = (z: string | undefined): z is Zone => ZONES.includes(z as Zone);
export const zoneOf = (muscle: string | null | undefined): Zone | null => { const z = muscle ? MUSCLE_GROUPS[muscle] : undefined; return isZone(z) ? z : null; };
/** Zones des muscles secondaires, sans doublon ni la zone principale */
export const otherZones = (muscles: string[], main: Zone | null): Zone[] =>
  [...new Set(muscles.map(zoneOf).filter((z): z is Zone => !!z && z !== main))];
const sentence = (words: string[]) => words.map((w, i) => (i ? w.toLocaleLowerCase('fr') : w)).join(', ');

const MODES: Record<string, Mode> = { t: 'time', kt: 'load-time' };
export const CATALOG: Exo[] = ROWS.map(([id, name, muscle, sec = '', img = '', olds = '', flag = '', zone = '']) => {
  const main = isZone(zone) ? zone : zoneOf(muscle);
  const second = sec ? sec.split(' ') : [];
  return {
    id, name, zone: main, others: otherZones(second, main), detail: sentence(second.map(m => MUSCLES[m] ?? m)),
    mode: MODES[flag] ?? 'reps', body: flag === 'b', img: img || null, olds,
  };
}).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const BY_ID = new Map(CATALOG.map(e => [e.id, e]));

const fromCustom = (c: CustomExo): Exo => ({
  id: c.id, name: c.name, zone: c.zone, others: c.zone ? c.others.filter(z => z !== c.zone) : [...ZONES], detail: c.zone ? sentence(c.others) : '',
  mode: c.mode, body: false, img: null, olds: '', custom: true,
});

/** Exercices sur mesure, supprimés compris : les routines et les séances qui s'en servent les gardent */
const customCache = new WeakMap<Item, Exo>();
function customOf(item: Item | undefined): Exo | null {
  if (!item?.data) return null;
  let e = customCache.get(item);
  if (!e) { e = fromCustom(item.data as CustomExo); customCache.set(item, e); }
  return e;
}
export const isMine = (id: string) => id.startsWith('x-');
/** L'exercice de cet identifiant ; null s'il est inconnu (appareil pas à jour) */
export const exoById = (items: Items, id: string): Exo | null => BY_ID.get(id) ?? customOf(items[`ex:${id}`]);

const hidden = (i: Item) => !!i.deleted || !!(i.data as { hidden?: boolean } | undefined)?.hidden;
/** Toute la liste proposée : catalogue et exercices sur mesure, par ordre alphabétique */
export function allExos(items: Items): Exo[] {
  const mine = Object.entries(items).flatMap(([k, v]) => (k.startsWith('ex:') && !hidden(v) ? customOf(v) ?? [] : []));
  return mine.length ? [...CATALOG, ...mine].sort((a, b) => a.name.localeCompare(b.name, 'fr')) : CATALOG;
}

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase();
const hay = new WeakMap<Exo, string>();
/** Recherche sans accents, dans le nom et les anciens noms : tous les mots doivent y être ; le début du nom passe devant */
export function searchExos(list: Exo[], text: string): Exo[] {
  const words = fold(text).split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return list;
  const found = list.filter(e => {
    let h = hay.get(e);
    if (!h) { h = fold(`${e.name} ${e.olds}`); hay.set(e, h); }
    return words.every(w => h.includes(w));
  });
  const wanted = words.join(' ');
  const rank = (e: Exo) => { const n = fold(e.name).replace(/[^a-z0-9]+/g, ' ').trim(); return n.startsWith(wanted) ? 0 : n.startsWith(words[0]) ? 1 : words.every(w => n.includes(w)) ? 2 : 3; };
  return found.map(e => [rank(e), e] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}

/** Exercice venu de Hevy (amis reliés) : mêmes zones, mêmes calculs */
const hevyCache = new WeakMap<HevyTemplate, Exo>();
export function exoFromHevy(id: string, name: string, t: HevyTemplate | undefined): Exo {
  const cached = t && hevyCache.get(t);
  if (cached) return cached;
  const main = zoneOf(t?.primary), type = t?.type ?? '';
  const e: Exo = {
    id, name, zone: main, others: otherZones(t?.secondary ?? [], main), detail: sentence((t?.secondary ?? []).map(m => MUSCLES[m] ?? m)),
    mode: /duration/.test(type) && !/distance/.test(type) ? (/weight/.test(type) ? 'load-time' : 'time') : 'reps', body: false, img: null, olds: '',
  };
  if (t) hevyCache.set(t, e);
  return e;
}
