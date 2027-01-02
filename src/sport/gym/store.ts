// Données de la musculation : enregistrées sur l'appareil, synchronisées avec le code de synchro.
// Seule porte pour les modifier : put / remove / restore. Une suppression est un élément `deleted: true`.
import { create } from 'zustand';
import { generateId, toLocalDateStr } from '@/lib/dateUtils';
import { seal, unseal } from '@/lib/seal';
import type { HevyLink, HevyLinks } from '../hevyRead';
import { gymDb, type Row } from './db';
import type { CustomExo, GymSession, Item, Items, Routine } from './types';

const MAX_SIZE = 20_000; // limite du serveur, par élément
const BATCH = 150;
/** Relecture complète de temps en temps : le serveur repousse alors l'oubli des vieilles séances (un an sans lecture) */
const FULL_MS = 30 * 86_400_000;

interface GymState {
  items: Items;
  loaded: boolean;
  /** Change à chaque modification faite ici (pas à ce qui arrive d'un autre appareil) */
  edits: number;
  syncing: boolean;
  syncError: string | null;
  load: () => Promise<void>;
  put: (key: string, data: unknown) => void;
  /** Beaucoup d'un coup (copie de Hevy). Renvoie les clés trop longues, laissées de côté */
  putAll: (entries: Record<string, unknown>) => string[];
  remove: (key: string) => void;
  /** « Annuler » : remet ces éléments comme ils étaient (undefined : n'existait pas) */
  restore: (before: Record<string, Item | undefined>) => void;
  sync: (code: string) => Promise<void>;
  /** Sauvegarde : ce qui existe, sans les suppressions */
  exportItems: () => Items;
  importItems: (items: unknown) => Promise<void>;
  reset: () => Promise<void>;
}

const KEY = /^(ex|fav|rt|jour|se|mes|hv|ph):[A-Za-z0-9_-]{1,64}$/;
const secret = (key: string) => key.startsWith('mes:');
const isItem = (v: unknown): v is Item => !!v && typeof v === 'object' && Number.isFinite((v as Item).updatedAt);
const clean = ({ updatedAt, data, deleted }: Item): Item => (deleted ? { updatedAt, deleted: true } : { updatedAt, data });
/** Toujours plus récent que la version en place, même si l'horloge a reculé */
const stamp = (prev: Item | undefined) => Math.max(Date.now(), (prev?.updatedAt ?? 0) + 1);

const getMeta = async <T,>(id: string, fallback: T) => ((await gymDb.meta.get(id))?.value as T | undefined) ?? fallback;
const setMeta = (id: string, value: unknown) => gymDb.meta.put({ id, value });

/** Écritures l'une après l'autre : la dernière modification est toujours la dernière enregistrée */
let writing: Promise<unknown> = Promise.resolve();
const write = (run: () => Promise<unknown>) => { writing = writing.then(run).catch(err => console.error('Sport : enregistrement', err)); return writing; };
let loading: Promise<void> | null = null;

export const useGym = create<GymState>((set, get) => {
  const apply = (changes: Items) => {
    set(s => ({ items: { ...s.items, ...changes }, edits: s.edits + 1 }));
    void write(() => gymDb.items.bulkPut(Object.entries(changes).map(([key, v]): Row => ({ key, ...clean(v), dirty: 1 }))));
  };
  return {
    items: {}, loaded: false, edits: 0, syncing: false, syncError: null,

    load: () => (loading ??= (async () => {
      try {
        const rows = await gymDb.items.toArray();
        // Ce qui a été touché pendant la lecture reste
        set(s => ({ items: { ...Object.fromEntries(rows.map(r => [r.key, clean(r)])), ...s.items }, loaded: true }));
      } catch { set({ loaded: true }); /* stockage indisponible : l'app marche, sans garder */ }
    })()),

    put: (key, data) => {
      if (JSON.stringify(data).length > MAX_SIZE - 200) throw new Error('Trop long pour être enregistré');
      apply({ [key]: { updatedAt: stamp(get().items[key]), data } });
    },
    putAll: (entries) => {
      const out: Items = {}, tooLong: string[] = [];
      for (const [k, data] of Object.entries(entries)) { if (JSON.stringify(data).length > MAX_SIZE - 200) tooLong.push(k); else out[k] = { updatedAt: stamp(get().items[k]), data }; }
      if (Object.keys(out).length) apply(out);
      return tooLong;
    },
    remove: (key) => { if (get().items[key]) apply({ [key]: { updatedAt: stamp(get().items[key]), deleted: true } }); },
    restore: (before) => apply(Object.fromEntries(Object.entries(before).map(([k, v]) => {
      const updatedAt = stamp(get().items[k]);
      return [k, v && !v.deleted ? { updatedAt, data: v.data } : { updatedAt, deleted: true }];
    }))),

    sync: async (code) => {
      if (get().syncing || !code) return;
      set({ syncing: true });
      try {
        await get().load();
        await writing;
        // Autre code qu'au dernier échange : cet espace ne connaît rien d'ici, on lui envoie tout
        if ((await getMeta('code', '')) !== code) {
          await gymDb.transaction('rw', gymDb.items, gymDb.meta, async () => {
            await gymDb.items.toCollection().modify({ dirty: 1 });
            await gymDb.meta.bulkPut([{ id: 'code', value: code }, { id: 'since', value: 0 }, { id: 'full', value: 0 }]);
          });
        }
        for (let turn = 0; turn < 50; turn++) {
          const waiting = (await gymDb.items.toArray()).filter(r => r.dirty && KEY.test(r.key));
          const sent = waiting.slice(0, BATCH);
          const changes: Items = {};
          for (const r of sent) changes[r.key] = r.deleted || !secret(r.key) ? clean(r) : { updatedAt: r.updatedAt, data: await seal(code, r.data) };
          let again = 0;
          const full = Date.now() - (await getMeta('full', 0)) > FULL_MS;
          const since = full ? 0 : await getMeta('since', 0);
          const received: Record<string, unknown> = {};
          let serverTime = 0;
          // Relecture complète : le serveur répond en plusieurs fois si l'historique est long
          for (let from: string | undefined, page = 0; page < 60; page++) {
            const res = await fetch('/api/budget/sync', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              // « sport » et pas « changes » : un serveur d'avant, qui rangerait tout dans le budget, n'y voit rien à écrire
              body: JSON.stringify({ code, scope: 'sport', since, sport: page ? {} : changes, from }),
            });
            const r = (await res.json().catch(() => ({}))) as { scope?: string; items?: Record<string, unknown>; serverTime?: number; next?: string; error?: string };
            if (!res.ok || r.scope !== 'sport' || !r.items || typeof r.serverTime !== 'number') throw new Error(r.error ?? 'Le serveur ne connaît pas encore cette synchro');
            Object.assign(received, r.items);
            serverTime ||= r.serverTime;
            if (!r.next) break;
            from = r.next;
          }

          const fresh: Items = {};
          for (const [k, v] of Object.entries(received)) {
            if (!KEY.test(k) || !isItem(v) || (get().items[k]?.updatedAt ?? 0) >= v.updatedAt) continue;
            if (v.deleted) fresh[k] = { updatedAt: v.updatedAt, deleted: true };
            else if (!secret(k)) fresh[k] = { updatedAt: v.updatedAt, data: v.data };
            else { const o = await unseal(code, v.data); if (o.ok) fresh[k] = { updatedAt: v.updatedAt, data: o.value }; }
          }
          // Le déchiffrement prend du temps : on revérifie avant d'appliquer
          for (const k of Object.keys(fresh)) if ((get().items[k]?.updatedAt ?? 0) >= fresh[k].updatedAt) delete fresh[k];
          if (Object.keys(fresh).length) set(s => ({ items: { ...s.items, ...fresh } }));
          await write(() => gymDb.transaction('rw', gymDb.items, gymDb.meta, async () => {
            await gymDb.items.bulkPut(Object.entries(fresh).map(([key, v]) => ({ key, ...v })));
            // Envoyé, et pas modifié depuis : plus rien à envoyer
            for (const r of sent) await gymDb.items.where('key').equals(r.key).and(x => x.updatedAt === r.updatedAt).modify({ dirty: undefined });
            await gymDb.meta.put({ id: 'since', value: serverTime });
            if (since === 0) {
              // Tout relu : ce que le serveur n'a pas (ou plus) lui est renvoyé
              await gymDb.meta.put({ id: 'full', value: Date.now() });
              const known = new Set([...Object.keys(received), ...sent.map(r => r.key)]);
              again = await gymDb.items.filter(x => !x.dirty && !known.has(x.key)).modify({ dirty: 1 });
            }
          }));
          if (waiting.length <= sent.length && !again) break;
        }
        set({ syncing: false, syncError: null });
      } catch (e) {
        set({ syncing: false, syncError: e instanceof Error ? e.message : 'Synchro impossible' });
      }
    },

    exportItems: () => Object.fromEntries(Object.entries(get().items).filter(([, v]) => !v.deleted)),
    importItems: async (raw) => {
      if (!raw || typeof raw !== 'object') return; // sauvegarde d'avant la musculation : on ne touche à rien
      await get().load();
      const now = Date.now(), before = get().items, items: Items = {};
      for (const [k, v] of Object.entries(raw)) {
        // Plus récent que tout ce qui existe : une restauration l'emporte sur une suppression
        if (KEY.test(k) && isItem(v) && !v.deleted && v.data !== undefined) items[k] = { updatedAt: Math.max(now, (before[k]?.updatedAt ?? 0) + 1), data: v.data };
      }
      set(s => ({ items, edits: s.edits + 1 }));
      await write(() => gymDb.transaction('rw', gymDb.items, gymDb.meta, async () => {
        await gymDb.items.clear();
        await gymDb.items.bulkPut(Object.entries(items).map(([key, v]): Row => ({ key, ...v, dirty: 1 })));
        await setMeta('since', 0);
      }));
    },
    reset: async () => {
      set({ items: {}, syncError: null });
      await write(() => gymDb.transaction('rw', gymDb.items, gymDb.meta, async () => { await gymDb.items.clear(); await gymDb.meta.clear(); }));
    },
  };
});

// ——— Lecture ———

const live = <T,>(items: Items, prefix: string): [string, T][] =>
  Object.entries(items).flatMap(([k, v]) => (k.startsWith(prefix) && !v.deleted && v.data ? [[k.slice(prefix.length), v.data as T] as [string, T]] : []));

/** Dernier résultat gardé tant que les éléments n'ont pas changé (les sélecteurs rendent la même liste) */
function memo<T>(read: (items: Items) => T) {
  let last: Items | null = null, out: T;
  return (items: Items) => { if (items !== last) { last = items; out = read(items); } return out; };
}
/** Comme memo, mais garde aussi le résultat d'avant s'il est identique : rien ne se recalcule quand autre chose change */
function steady<T>(read: (items: Items) => T) {
  let text = '', out: T;
  return memo(items => { const v = read(items), t = JSON.stringify(v); if (t !== text) { text = t; out = v; } return out; });
}
export const selectRoutines = memo(items => live<Routine>(items, 'rt:').map(x => x[1]).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'fr')));
export const selectFavorites = memo(items => new Set(live<unknown>(items, 'fav:').map(x => x[0])));
export const selectSessions = memo(items => live<GymSession>(items, 'se:').map(x => x[1]).sort((a, b) => a.start.localeCompare(b.start)));
export const selectLinks = steady(items => Object.fromEntries(live<HevyLink>(items, 'hv:')) as HevyLinks);
/** Séances copiées de Hevy puis supprimées ici : elles ne reviennent pas tant que Hevy reste relié */
export const selectGone = steady(items => Object.entries(items).flatMap(([k, v]) => (v.deleted && k.startsWith('se:') ? /-h(.+)$/.exec(k)?.[1] ?? [] : [])));
export const selectMeasures = memo(items => live<Record<string, number>>(items, 'mes:').sort((a, b) => a[0].localeCompare(b[0])));
export const routineById = (items: Items, id: string | null | undefined): Routine | null => {
  const v = id ? items[`rt:${id}`] : undefined;
  return v && !v.deleted ? (v.data as Routine) : null;
};
/** Routine choisie pour ce jour de semaine (getDay) ; l'appelant vérifie que le type du jour est Salle ou Street workout */
export const dayRoutine = (items: Items, day: number | string): Routine | null => {
  const v = items[`jour:${day}`];
  return v && !v.deleted ? routineById(items, (v.data as { rt?: string } | undefined)?.rt) : null;
};

// ——— Écriture ———

const snapshot = (...keys: string[]) => { const { items } = useGym.getState(); return Object.fromEntries(keys.map(k => [k, items[k]])); };
const undoOf = (keys: string[]) => { const before = snapshot(...keys); return () => useGym.getState().restore(before); };

export const newId = () => generateId();
/** Identifiant d'une séance : commence par son année de création (le serveur range les séances par année) */
export const newSessionId = () => `${toLocalDateStr().replace(/-/g, '')}-${Math.random().toString(36).slice(2, 11)}`;

export function saveRoutine(r: Omit<Routine, 'id' | 'order'> & Partial<Pick<Routine, 'id' | 'order'>>): Routine {
  const all = selectRoutines(useGym.getState().items);
  const routine: Routine = { id: r.id ?? newId(), order: r.order ?? Math.max(0, ...all.map(x => x.order)) + 1, name: r.name, items: r.items };
  useGym.getState().put(`rt:${routine.id}`, routine);
  return routine;
}
/** Renvoie de quoi annuler. Les jours qui l'utilisent gardent son identifiant : ils la retrouvent avec « Annuler » */
export function deleteRoutine(id: string) { const undo = undoOf([`rt:${id}`]); useGym.getState().remove(`rt:${id}`); return undo; }
export function duplicateRoutine(r: Routine): Routine {
  const names = new Set(selectRoutines(useGym.getState().items).map(x => x.name));
  let name = `${r.name} (copie)`;
  for (let i = 2; names.has(name); i++) name = `${r.name} (copie ${i})`;
  return saveRoutine({ name, items: r.items });
}
export const setDayRoutine = (day: number, rt: string | null) => {
  if (rt) useGym.getState().put(`jour:${day}`, { rt }); else useGym.getState().remove(`jour:${day}`);
};
export const toggleFavorite = (id: string) => {
  const on = selectFavorites(useGym.getState().items).has(id);
  if (on) useGym.getState().remove(`fav:${id}`); else useGym.getState().put(`fav:${id}`, { at: Date.now() });
};
export function saveCustomExo(c: Omit<CustomExo, 'id'> & { id?: string }): string {
  const id = c.id ?? `x-${newId()}`;
  useGym.getState().put(`ex:${id}`, { ...c, id });
  return id;
}
/** Il quitte la liste, mais ses données restent : les routines et les séances qui s'en servent le gardent */
export function hideCustomExo(id: string) {
  const undo = undoOf([`ex:${id}`]), cur = useGym.getState().items[`ex:${id}`];
  if (cur?.data) useGym.getState().put(`ex:${id}`, { ...(cur.data as object), hidden: true });
  return undo;
}
export const saveSession = (s: GymSession) => useGym.getState().put(`se:${s.id}`, s);
export function deleteSession(id: string) { const undo = undoOf([`se:${id}`]); useGym.getState().remove(`se:${id}`); return undo; }
/** Mesures d'un jour : seules les valeurs données changent (null efface) */
export function saveMeasures(date: string, patch: Record<string, number | null>) {
  const key = `mes:${date}`, undo = undoOf([key]), cur = useGym.getState().items[key];
  const data: Record<string, number> = { ...(cur && !cur.deleted ? (cur.data as Record<string, number>) : {}) };
  for (const [k, v] of Object.entries(patch)) if (v === null) delete data[k]; else data[k] = v;
  if (Object.keys(data).length) useGym.getState().put(key, data); else useGym.getState().remove(key);
  return undo;
}
