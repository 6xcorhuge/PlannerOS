// Séances Hevy et planning sport côté appareil : copie locale + état de connexion.
import { create } from 'zustand';
import { db } from '@/lib/db';
import { callHevy, type HevyTemplate, type HevyWorkout } from './hevy';
import { emptyPlan, type SportPlan } from './plan';

const CONNECTED_KEY = 'planneros:hevy:connected';
const GARMIN_KEY = 'planneros:garmin:connected';
const PLAN_KEY = 'planneros:sport:plan';
const TPL_KEY = 'planneros:hevy:templates';

function readJson<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}

interface SportState {
  workouts: HevyWorkout[];
  templates: Record<string, HevyTemplate>;
  plan: SportPlan;
  connected: boolean;
  garminConnected: boolean;
  setGarminConnected: (v: boolean) => void;
  syncing: boolean;
  lastPulledAt: number | null;
  error: string | null;
  /** Séance à ouvrir en arrivant sur l'onglet Sport (depuis l'Agenda) */
  focusDate: string | null;
  load: () => Promise<void>;
  replaceAll: (workouts: HevyWorkout[], templates?: Record<string, HevyTemplate>) => Promise<void>;
  setConnected: (v: boolean) => void;
  pull: (code: string) => Promise<number>;
  /** Modifie le planning (et l'envoie au serveur si la synchro est active) */
  updatePlan: (patch: Partial<SportPlan>, code: string | null) => void;
  /** Reçoit le planning du serveur : garde la version la plus récente */
  mergePlan: (remote: unknown) => void;
  setFocusDate: (d: string | null) => void;
}

const sortDesc = (list: HevyWorkout[]) => [...list].sort((a, b) => b.start_time.localeCompare(a.start_time));

export const useSportStore = create<SportState>((set, get) => ({
  workouts: [],
  templates: readJson(TPL_KEY, {}),
  plan: { ...emptyPlan(), ...readJson<Partial<SportPlan>>(PLAN_KEY, {}) },
  connected: localStorage.getItem(CONNECTED_KEY) === '1',
  garminConnected: localStorage.getItem(GARMIN_KEY) === '1',
  syncing: false,
  lastPulledAt: null,
  error: null,
  focusDate: null,

  load: async () => {
    set({ workouts: sortDesc(await db.workouts.toArray()) });
  },

  replaceAll: async (workouts, templates) => {
    await db.transaction('rw', db.workouts, async () => {
      await db.workouts.clear();
      await db.workouts.bulkPut(workouts);
    });
    if (templates) localStorage.setItem(TPL_KEY, JSON.stringify(templates));
    set(s => ({ workouts: sortDesc(workouts), templates: templates ?? s.templates }));
  },

  setConnected: (v) => {
    if (v) localStorage.setItem(CONNECTED_KEY, '1');
    else localStorage.removeItem(CONNECTED_KEY);
    set({ connected: v });
  },

  setGarminConnected: (v) => {
    if (v) localStorage.setItem(GARMIN_KEY, '1');
    else localStorage.removeItem(GARMIN_KEY);
    set({ garminConnected: v });
  },

  pull: async (code) => {
    if (get().syncing) return 0;
    set({ syncing: true, error: null });
    try {
      const r = await callHevy(code, 'pull');
      if (r.plan) get().mergePlan(r.plan);
      get().setConnected(!!r.connected);
      get().setGarminConnected(!!r.garmin);
      await get().replaceAll(r.workouts ?? [], r.templates);
      set({ syncing: false, lastPulledAt: Date.now(), error: r.error ?? null });
      return r.changed ?? 0;
    } catch (err) {
      set({ syncing: false, error: err instanceof Error ? err.message : 'Synchro Hevy impossible' });
      return 0;
    }
  },

  updatePlan: (patch, code) => {
    const plan: SportPlan = { ...get().plan, ...patch, updatedAt: Date.now() };
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
    set({ plan });
    if (code) void callHevy(code, 'plan-save', undefined, plan).catch(() => undefined);
  },

  mergePlan: (remote) => {
    if (!remote || typeof remote !== 'object') return;
    const r = remote as SportPlan;
    if ((r.updatedAt ?? 0) <= get().plan.updatedAt) return;
    const plan = { ...emptyPlan(), ...r };
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
    set({ plan });
  },

  setFocusDate: (d) => set({ focusDate: d }),
}));
