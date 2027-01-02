// La séance en cours. Deux places : « live » (en direct, enregistrée sur l'appareil à chaque geste : on la retrouve après
// avoir fermé l'app) et « draft » (séance passée ou correction, gardée jusqu'à « Enregistrer »).
// Le catalogue n'est pas lu ici : nom et façon de noter sont copiés dans la séance.
import { create } from 'zustand';
import { generateId } from '@/lib/dateUtils';
import { newSessionId } from './store';
import { isComplete, keepsRoutine } from './session';
import { totals, volumeText } from './calc';
import { setSuperset, tidy, withRest } from './superset';
import { DEFAULT_REST, DEFAULT_SETS, LIBRE, MAX_REST, type GymSession, type Mode, type Routine, type SetLog } from './types';

export interface LiveSet extends SetLog { id: string; done?: boolean }
/** k : repère de cette ligne dans la séance (le même exercice peut y être deux fois) */
export interface LiveExo { k: string; ss?: string; hv?: string; note?: string; ex: string; name: string; mode: Mode; rest: number; sets: LiveSet[] }
export interface Live extends Pick<GymSession, 'id' | 'type' | 'start' | 'rt' | 'title' | 'note' | 'media' | 'kcal' | 'from'> {
  /** live : en direct ; past : séance passée ; edit : correction d'une séance enregistrée */
  kind: 'live' | 'past' | 'edit';
  /** Fin (séance passée ou corrigée) */
  end?: string;
  exos: LiveExo[];
  /** Repos en cours : heure de fin (ms), pas un compteur */
  rest?: { until: number; total: number } | null;
  /** Chrono d'une série au temps : série et heure de départ */
  timer?: { set: string; at: number } | null;
  /** Dernière série cochée (ms) */
  at?: number;
  /** Dernier « Continuer » d'une séance oubliée (ms) */
  asked?: number;
}
export type Slot = 'live' | 'draft';
/** Ce qu'il faut savoir d'un exercice pour l'ajouter */
export interface ExoRef { ex: string; name: string; mode: Mode }

const KEY = 'planneros:gym-live';
const rows = (n: number): LiveSet[] => Array.from({ length: n }, () => ({ id: generateId() }));

function read(): Live | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Live | null;
    return v && v.kind === 'live' && typeof v.id === 'string' && Number.isFinite(Date.parse(v.start)) && Array.isArray(v.exos) ? { ...v, exos: v.exos.map(e => ({ ...e, k: e.k ?? e.ex })) } : null;
  } catch { return null; }
}

interface LiveState {
  live: Live | null;
  draft: Live | null;
  /** Page ouverte en plein écran */
  open: Slot | null;
  start: (o: { type: Live['type']; routine: Routine | null; refs: ExoRef[] }) => void;
  openDraft: (d: Live) => void;
  show: (slot: Slot | null) => void;
  patch: (slot: Slot, f: (l: Live) => Live) => void;
  drop: (slot: Slot) => void;
}
export const useLive = create<LiveState>((set, get) => ({
  live: read(), draft: null, open: null,
  start: ({ type, routine, refs }) => {
    if (get().live) { set({ open: 'live' }); return; } // une seule séance à la fois : on rouvre celle en cours
    set({ live: newLive({ kind: 'live', type, start: new Date().toISOString(), routine, refs }), open: 'live' });
  },
  openDraft: (draft) => set({ draft, open: 'draft' }),
  show: (open) => set({ open }),
  patch: (slot, f) => set(s => (s[slot] ? { [slot]: f(s[slot]!) } : {})),
  drop: (slot) => set(s => ({ [slot]: null, open: s.open === slot ? null : s.open })),
}));
useLive.subscribe((s, prev) => {
  if (s.live === prev.live) return;
  try { if (s.live) localStorage.setItem(KEY, JSON.stringify(s.live)); else localStorage.removeItem(KEY); } catch { /* stockage plein : la séance continue en mémoire */ }
});

/** Nouvelle séance, en direct ou passée. refs : exercices de la routine, dans l'ordre */
export function newLive({ kind, type, start, end, routine, refs, ...more }: {
  kind: 'live' | 'past'; type: Live['type']; start: string; end?: string; routine: Routine | null; refs: ExoRef[];
} & Partial<Pick<Live, 'title' | 'note' | 'media' | 'kcal'>>): Live {
  return {
    id: newSessionId(), kind, type, start, end, ...more,
    ...(routine ? { rt: { id: routine.id, name: routine.name, exos: routine.items.map(i => i.ex) } } : {}),
    exos: refs.map((r, i) => { const x = routine?.items[i]; return { ...r, k: generateId(), ...(x?.ss ? { ss: x.ss } : {}), rest: x?.rest ?? DEFAULT_REST, sets: rows(x?.sets ?? DEFAULT_SETS) }; }),
    ...(kind === 'live' ? { at: Date.now() } : {}),
  };
}
/** Séance enregistrée → page de correction */
export const editOf = (s: GymSession): Live => ({
  id: s.id, kind: 'edit', type: s.type, start: s.start, end: s.end, rt: s.rt, title: s.title, note: s.note, media: s.media, kcal: s.kcal, from: s.from,
  exos: s.exos.map(e => ({ k: generateId(), ...(e.ss ? { ss: e.ss } : {}), ...(e.hv ? { hv: e.hv } : {}), ...(e.note ? { note: e.note } : {}), ex: e.ex, name: e.name, mode: e.mode, rest: e.rest ?? DEFAULT_REST, sets: e.sets.map(x => ({ ...x, id: generateId(), done: true })) })),
});

// ——— Lecture ———
export const linked = (l: Live) => keepsRoutine(l.rt?.exos, l.exos.map(e => e.ex));
export const liveTitle = (l: Live) => l.title?.trim() || (linked(l) ? l.rt!.name : LIBRE);
export const doneSets = (l: Live) => l.exos.flatMap(e => e.sets.filter(s => s.done));
export const liveStats = (l: Live) => {
  const done = doneSets(l), t = totals(done), all = l.exos.reduce((a, e) => a + e.sets.length, 0);
  return { done: done.length, all, volume: volumeText(t), missedSets: all - done.length, missedExos: l.exos.filter(e => !e.sets.some(s => s.done)).length };
};
/** Ce qui sera enregistré : les séries cochées. Les exercices sans série restent si la séance vient d'une routine (le lien se calcule dessus) */
export function toSession(l: Live, end: string): GymSession {
  const opt = <T,>(k: string, v: T | undefined) => (v ? { [k]: v } : {});
  return {
    id: l.id, type: l.type, start: l.start, end: end > l.start ? end : l.start, ...opt('rt', l.rt), ...opt('title', l.title?.trim()), ...opt('note', l.note), ...opt('media', l.media?.length ? l.media : undefined), ...opt('kcal', l.kcal), ...(l.from ? { from: { ...l.from, own: true as const } } : {}),
    exos: tidy(l.exos).map(e => ({ ex: e.ex, name: e.name, mode: e.mode, rest: e.rest, ...(e.ss ? { ss: e.ss } : {}), ...(e.hv ? { hv: e.hv } : {}), ...(e.note ? { note: e.note } : {}), sets: e.sets.filter(s => s.done).map(({ kg, reps, s, rpe, m, t }): SetLog => ({
      ...(kg ? { kg } : {}), ...(reps !== undefined ? { reps } : {}), ...(s !== undefined ? { s } : {}), ...(rpe !== undefined ? { rpe } : {}), ...(m ? { m } : {}), ...(t ? { t } : {}),
    })) })).filter(e => e.sets.length || l.rt),
  };
}

/** Après une série cochée dans un superset : l'exercice suivant du tour, ou le premier du tour d'après (round : le tour est fini, on se repose) */
export function nextInSuperset(l: Live, k: string): { k: string; set: string; round: boolean } | null {
  const e = l.exos.find(x => x.k === k), group = e?.ss ? l.exos.filter(x => x.ss === e.ss) : [];
  if (!e || group.length < 2) return null;
  const done = (x: LiveExo) => x.sets.filter(s => s.done).length, left = (x: LiveExo) => x.sets.find(s => !s.done);
  const i = group.indexOf(e), turn = [...group.slice(i + 1), ...group.slice(0, i)];
  const late = turn.find(x => left(x) && done(x) < done(e)), to = late ?? group.find(left);
  return to ? { k: to.k, set: left(to)!.id, round: !late } : null;
}

// ——— Gestes (fonctions pures, appliquées avec patch). `ex` est le repère k de la ligne ———
const onExo = (l: Live, ex: string, f: (e: LiveExo) => LiveExo): Live => ({ ...l, exos: l.exos.map(e => (e.k === ex ? f(e) : e)) });
const onSet = (l: Live, ex: string, id: string, f: (s: LiveSet) => LiveSet) => onExo(l, ex, e => ({ ...e, sets: e.sets.map(s => (s.id === id ? f(s) : s)) }));

/** Une case change ; valeur absente : vide */
export const setValues = (ex: string, id: string, v: Partial<SetLog>) => (l: Live) => onSet(l, ex, id, s => ({ ...s, ...v }));
/** Coche avec les valeurs affichées (gris compris) et lance le repos. Il manque les répétitions ou le temps : rien ne change */
export const check = (ex: string, id: string, shown: SetLog, now = Date.now()) => (l: Live): Live => {
  const e = l.exos.find(x => x.k === ex), s = e?.sets.find(x => x.id === id);
  if (!e || !s) return l;
  const full: LiveSet = { ...s, done: true };
  for (const k of ['kg', 'reps', 's'] as const) if (full[k] === undefined && shown[k] !== undefined) full[k] = shown[k];
  if (!isComplete(e.mode, full)) return l;
  const out = onSet(l, ex, id, () => full);
  const last = out.exos.every(x => x.sets.every(y => y.done));
  // Superset : on enchaîne sans repos tant que le tour n'est pas fini
  const chain = nextInSuperset(out, ex)?.round === false;
  return l.kind !== 'live' ? out : { ...out, at: now, timer: l.timer?.set === id ? null : l.timer, rest: e.rest && !last && !chain ? { until: now + e.rest * 1000, total: e.rest } : null };
};
export const uncheck = (ex: string, id: string) => (l: Live) => onSet(l, ex, id, s => ({ ...s, done: false }));
export const addSet = (ex: string) => (l: Live) => onExo(l, ex, e => ({ ...e, sets: [...e.sets, ...rows(1)] }));
export const removeSet = (ex: string, id: string) => (l: Live): Live => ({ ...onExo(l, ex, e => ({ ...e, sets: e.sets.filter(s => s.id !== id) })), timer: l.timer?.set === id ? null : l.timer });
export const addExos = (refs: ExoRef[]) => (l: Live): Live => ({ ...l, exos: [...l.exos, ...refs.map(r => ({ ...r, k: generateId(), rest: DEFAULT_REST, sets: rows(DEFAULT_SETS) }))] });
export const replaceExo = (ex: string, r: ExoRef) => (l: Live) => onExo(l, ex, e => ({ ...r, k: e.k, ...(e.ss ? { ss: e.ss } : {}), rest: e.rest, sets: rows(Math.max(1, e.sets.length)) }));
export const removeExo = (ex: string) => (l: Live): Live => ({ ...l, exos: tidy(l.exos.filter(e => e.k !== ex)), timer: l.exos.find(e => e.k === ex)?.sets.some(s => s.id === l.timer?.set) ? null : l.timer });
export const moveExo = (ex: string, d: number) => (l: Live): Live => {
  const i = l.exos.findIndex(e => e.k === ex), exos = [...l.exos];
  if (i < 0 || i + d < 0 || i + d >= exos.length) return l;
  [exos[i], exos[i + d]] = [exos[i + d], exos[i]];
  return { ...l, exos };
};
export const setRest = (ex: string, rest: number) => (l: Live): Live => ({ ...l, exos: withRest(l.exos, l.exos.findIndex(e => e.k === ex), rest) });
/** Enchaîner cette ligne avec d'autres (repères k) ; aucune : elle redevient seule */
export const linkExos = (k: string, others: string[]) => (l: Live): Live => ({ ...l, exos: setSuperset(l.exos, l.exos.findIndex(e => e.k === k), others.map(o => l.exos.findIndex(e => e.k === o))) });
export const shiftRest = (sec: number, now = Date.now()) => (l: Live): Live => {
  if (!l.rest) return l;
  const until = Math.min(l.rest.until + sec * 1000, now + MAX_REST * 1000);
  return { ...l, rest: until <= now ? null : { until, total: Math.max(l.rest.total, Math.round((until - now) / 1000)) } };
};
export const stopRest = (l: Live): Live => ({ ...l, rest: null });
/** Chrono : un seul à la fois. Le relancer ailleurs note d'abord le temps de la série en cours */
export const startTimer = (ex: string, id: string, now = Date.now()) => (l: Live): Live => ({ ...stopTimer({}, now)(l), timer: { set: id, at: now }, rest: null, exos: stopTimer({}, now)(l).exos.map(e => (e.k === ex ? { ...e, sets: e.sets.map(s => (s.id === id ? { ...s, done: false } : s)) } : e)) });
export const stopTimer = (shown: SetLog, now = Date.now()) => (l: Live): Live => {
  const e = l.timer && l.exos.find(x => x.sets.some(s => s.id === l.timer!.set));
  if (!l.timer || !e) return { ...l, timer: null };
  const s = Math.max(1, Math.round((now - l.timer.at) / 1000)), id = l.timer.set;
  return check(e.k, id, shown, now)(onSet({ ...l, timer: null }, e.k, id, x => ({ ...x, s })));
};
/** « Tout cocher » d'une séance passée : chaque série avec ses valeurs affichées ; celles où il manque quelque chose restent */
export const checkAll = (shownOf: (e: LiveExo, i: number) => SetLog) => (l: Live): Live => {
  let out = l;
  for (const e of l.exos) e.sets.forEach((s, i) => { if (!s.done) out = check(e.k, s.id, shownOf(out.exos.find(x => x.k === e.k)!, i))(out); });
  return out;
};

/** Séance oubliée : rien de coché depuis 3 h */
export const FORGOT_MS = 3 * 3_600_000;
export const isForgotten = (l: Live | null, now = Date.now()) => !!l && now - Math.max(l.at ?? 0, l.asked ?? 0, Date.parse(l.start)) > FORGOT_MS;
