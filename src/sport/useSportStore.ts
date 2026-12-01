// Séances Hevy/Garmin et planning sport côté appareil : copie locale + état de connexion.
import { create } from 'zustand';
import { db } from '@/lib/db';
import { callHevy, mergeWatch, type HealthDay, type HevyTemplate, type HevyWorkout } from './hevy';
import { emptyPlan, type SportPlan } from './plan';

const CONNECTED_KEY = 'planneros:hevy:connected';
const GARMIN_KEY = 'planneros:garmin:connected';
const PLAN_KEY = 'planneros:sport:plan';
const TPL_KEY = 'planneros:hevy:templates';
const EXTRA_KEY = 'planneros:garmin:extras';

function readJson<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}

interface Extras { watch: HevyWorkout[]; health: Record<string, HealthDay>; report: Record<string, string> | null }

/** Tuiles par défaut ajoutées une fois (sommeil, km courus) */
function withDefaults(stored: Partial<SportPlan>): SportPlan {
  const plan: SportPlan = { ...emptyPlan(), ...stored };
  if ((stored.glanceV ?? 0) >= 2 || !stored.glance) return { ...plan, glanceV: 2 };
  const defaults = ['sleep', 'runKm'];
  return { ...plan, glance: [...defaults, ...stored.glance.filter(g => !defaults.includes(g))], glanceV: 2 };
}

interface SportState {
  /** Séances avec les données de montre rattachées */
  workouts: HevyWorkout[];
  raw: HevyWorkout[];
  watch: HevyWorkout[];
  health: Record<string, HealthDay>;
  garminReport: Record<string, string> | null;
  templates: Record<string, HevyTemplate>;
  plan: SportPlan;
  connected: boolean;
  garminConnected: boolean;
  syncing: boolean;
  lastPulledAt: number | null;
  error: string | null;
  focusDate: string | null;
  load: () => Promise<void>;
  replaceAll: (workouts: HevyWorkout[], templates?: Record<string, HevyTemplate>, extras?: Partial<Extras>) => Promise<void>;
  setConnected: (v: boolean) => void;
  setGarminConnected: (v: boolean) => void;
  pull: (code: string) => Promise<number>;
  updatePlan: (patch: Partial<SportPlan>, code: string | null) => void;
  mergePlan: (remote: unknown) => void;
  setFocusDate: (d: string | null) => void;
}

const extras0 = readJson<Extras>(EXTRA_KEY, { watch: [], health: {}, report: null });

export const useSportStore = create<SportState>((set, get) => ({
  workouts: [],
  raw: [],
  watch: extras0.watch,
  health: extras0.health,
  garminReport: extras0.report,
  templates: readJson(TPL_KEY, {}),
  plan: withDefaults(readJson<Partial<SportPlan>>(PLAN_KEY, {})),
  connected: localStorage.getItem(CONNECTED_KEY) === '1',
  garminConnected: localStorage.getItem(GARMIN_KEY) === '1',
  syncing: false,
  lastPulledAt: null,
  error: null,
  focusDate: null,

  load: async () => {
    const raw = await db.workouts.toArray();
    set({ raw, workouts: mergeWatch(raw, get().watch) });
  },

  replaceAll: async (workouts, templates, extras) => {
    await db.transaction('rw', db.workouts, async () => {
      await db.workouts.clear();
      await db.workouts.bulkPut(workouts);
    });
    if (templates) localStorage.setItem(TPL_KEY, JSON.stringify(templates));
    const ex: Extras = {
      watch: extras?.watch ?? get().watch,
      health: extras?.health ?? get().health,
      report: extras?.report !== undefined ? extras.report : get().garminReport,
    };
    localStorage.setItem(EXTRA_KEY, JSON.stringify(ex));
    set(s => ({
      raw: workouts, watch: ex.watch, health: ex.health, garminReport: ex.report,
      workouts: mergeWatch(workouts, ex.watch), templates: templates ?? s.templates,
    }));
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
      await get().replaceAll(r.workouts ?? [], r.templates, r.garmin
        ? { watch: r.garminWatch ?? [], health: r.health ?? {}, report: r.garminReport ?? null }
        : { watch: [], health: {}, report: null });
      set({ syncing: false, lastPulledAt: Date.now(), error: r.error ?? null });
      return r.changed ?? 0;
    } catch (err) {
      set({ syncing: false, error: err instanceof Error ? err.message : 'Synchro impossible' });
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
    const plan = withDefaults(r);
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
    set({ plan });
  },

  setFocusDate: (d) => set({ focusDate: d }),
}));
