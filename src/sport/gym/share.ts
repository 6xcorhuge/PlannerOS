// Partage d'une routine par lien (#routine=…), comme pour les tâches : tout est dans le lien, rien ne passe par le serveur.
// Ses exercices sur mesure voyagent avec elle. Jamais de kilos, de séances ni de mesures.
import { create } from 'zustand';
import { packCode, readCode, sendLink } from '@/lib/share';
import { saveRoutine, useGym } from './store';
import { tidy } from './superset';
import { MAX_REST, MAX_SETS, ZONES, type CustomExo, type Routine, type RoutineItem } from './types';

const LINK_RE = /#routine=([zj][A-Za-z0-9_-]+)/;
const ID_RE = /^[a-z0-9-]{1,64}$/;
const MAX_ITEMS = 60, MAX_TITLE = 60;
const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

export interface SharedRoutine { name: string; items: RoutineItem[]; custom: CustomExo[] }

export async function shareRoutine(r: Pick<Routine, 'name' | 'items'>): Promise<'shared' | 'copied' | 'cancelled' | 'error' | 'toolong'> {
  const { items } = useGym.getState();
  const custom = r.items.flatMap(i => { const c = items[`ex:${i.ex}`]?.data as CustomExo | undefined; return c ? [c] : []; });
  const groups = [...new Set(r.items.flatMap(i => i.ss ?? []))];
  const code = await packCode({
    n: r.name, i: r.items.map(i => [i.ex, i.sets, i.rest, ...(i.ss ? [groups.indexOf(i.ss)] : [])]),
    x: custom.length ? custom.map(c => [c.id, c.name, c.zone ? ZONES.indexOf(c.zone) : -1, c.others.map(z => ZONES.indexOf(z)), c.mode === 'time' ? 1 : 0]) : undefined,
  });
  if (!code) return 'toolong';
  return sendLink(`${window.location.origin}/#routine=${code}`, r.name, `Ma routine « ${r.name} »`);
}

/** Lecture d'un lien reçu : tout est vérifié, null s'il est illisible */
export async function parseRoutine(text: string): Promise<SharedRoutine | null> {
  const code = text.match(LINK_RE)?.[1];
  if (!code) return null;
  try {
    const o = await readCode(code) as { n?: unknown; i?: unknown; x?: unknown } | null;
    const custom = (Array.isArray(o?.x) ? o.x : []).slice(0, MAX_ITEMS).flatMap((x: unknown): CustomExo[] => {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !x[0].startsWith('x-') || !ID_RE.test(x[0]) || typeof x[1] !== 'string' || !x[1].trim()) return [];
      const others = Array.isArray(x[3]) ? [...new Set(x[3].flatMap((z: unknown) => ZONES[z as number] ?? []))] : [];
      return [{ id: x[0], name: x[1].trim().slice(0, MAX_TITLE), zone: ZONES[x[2] as number] ?? null, others, mode: x[4] === 1 ? 'time' : 'reps' }];
    });
    const items = (Array.isArray(o?.i) ? o.i : []).slice(0, MAX_ITEMS).flatMap((x: unknown): RoutineItem[] => {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !ID_RE.test(x[0])) return [];
      return [{ ex: x[0], sets: num(x[1], 1, MAX_SETS, 3), rest: num(x[2], 0, MAX_REST, 120), ...(Number.isInteger(x[3]) && (x[3] as number) >= 0 && (x[3] as number) < MAX_ITEMS ? { ss: `s${x[3]}` } : {}) }];
    });
    const name = typeof o?.n === 'string' ? o.n.trim().slice(0, MAX_TITLE) : '';
    return items.length ? { name: name || 'Routine partagée', items: tidy(items), custom } : null;
  } catch {
    return null;
  }
}

/** Ajoute sa copie, avec les exercices sur mesure qui manquent */
export function addShared(r: SharedRoutine): Routine {
  const { items, put } = useGym.getState();
  for (const c of r.custom) if (!items[`ex:${c.id}`]?.data) put(`ex:${c.id}`, c);
  return saveRoutine({ name: r.name, items: r.items });
}

export const hasRoutineLink = (text: string) => LINK_RE.test(text);
interface ShareState {
  /** null : fermé ; routine null : lien illisible */
  incoming: { routine: SharedRoutine | null; link: string; pasted: boolean } | null;
  open: (text: string, pasted?: boolean) => Promise<void>;
  close: () => void;
}
export const useRoutineShare = create<ShareState>()(set => ({
  incoming: null,
  open: async (text, pasted = false) => set({ incoming: { routine: await parseRoutine(text), link: `${window.location.origin}/${text.match(LINK_RE)?.[0] ?? ''}`, pasted } }),
  close: () => set({ incoming: null }),
}));
/** Lien ouvert dans l'app : aperçu, et adresse nettoyée (recharger ne le rouvre pas) */
export function readRoutineHash(): void {
  const hash = window.location.hash;
  if (!hash.startsWith('#routine=')) return;
  window.history.replaceState({}, '', window.location.pathname + window.location.search);
  void useRoutineShare.getState().open(hash);
}
