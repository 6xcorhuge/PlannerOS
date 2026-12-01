// Séances Hevy côté appareil : copie locale (Dexie) + état de connexion.
import { create } from 'zustand';
import { db } from '@/lib/db';
import { callHevy, type HevyWorkout } from './hevy';

const CONNECTED_KEY = 'planneros:hevy:connected';

interface SportState {
  workouts: HevyWorkout[];
  connected: boolean;
  syncing: boolean;
  lastPulledAt: number | null;
  error: string | null;
  load: () => Promise<void>;
  /** Remplace la copie locale par la liste complète renvoyée par le serveur */
  replaceAll: (workouts: HevyWorkout[]) => Promise<void>;
  setConnected: (v: boolean) => void;
  pull: (code: string) => Promise<number>;
}

const sortDesc = (list: HevyWorkout[]) => [...list].sort((a, b) => b.start_time.localeCompare(a.start_time));

export const useSportStore = create<SportState>((set, get) => ({
  workouts: [],
  connected: localStorage.getItem(CONNECTED_KEY) === '1',
  syncing: false,
  lastPulledAt: null,
  error: null,

  load: async () => {
    set({ workouts: sortDesc(await db.workouts.toArray()) });
  },

  replaceAll: async (workouts) => {
    await db.transaction('rw', db.workouts, async () => {
      await db.workouts.clear();
      await db.workouts.bulkPut(workouts);
    });
    set({ workouts: sortDesc(workouts) });
  },

  setConnected: (v) => {
    if (v) localStorage.setItem(CONNECTED_KEY, '1');
    else localStorage.removeItem(CONNECTED_KEY);
    set({ connected: v });
  },

  pull: async (code) => {
    if (get().syncing) return 0;
    set({ syncing: true, error: null });
    try {
      const r = await callHevy(code, 'pull');
      if (!r.connected) {
        get().setConnected(false);
        set({ syncing: false });
        return 0;
      }
      await get().replaceAll(r.workouts ?? []);
      set({ syncing: false, lastPulledAt: Date.now() });
      return r.changed ?? 0;
    } catch (err) {
      set({ syncing: false, error: err instanceof Error ? err.message : 'Synchro Hevy impossible' });
      return 0;
    }
  },
}));
