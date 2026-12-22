// État de la file (mode File) : ouverte en plein écran, filtre, chrono de la micro-tâche en cours.
// Le chrono est gardé en localStorage (il survit à un rechargement) et calculé depuis l'heure réelle.
import { create } from 'zustand';

export interface QueueRun { subId: string; taskId: string; startedAt: number }

interface QueueState {
  open: boolean;
  /** Filtre : id d'une liste (ou null = toute la file) */
  filter: string | null;
  /** Ouverte depuis le Focus d'une tâche de l'agenda : seulement ses étapes */
  onlyTaskId: string | null;
  run: QueueRun | null;
  openQueue: (filter?: string | null, onlyTaskId?: string | null) => void;
  closeQueue: () => void;
  setFilter: (filter: string | null) => void;
  setRun: (run: QueueRun | null) => void;
}

const KEY = 'planneros:queue-run';
const read = (): QueueRun | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };

export const useQueueStore = create<QueueState>(set => ({
  open: false,
  filter: null,
  onlyTaskId: null,
  run: read(),
  openQueue: (filter = null, onlyTaskId = null) => set({ open: true, filter, onlyTaskId }),
  closeQueue: () => set({ open: false, onlyTaskId: null }),
  setFilter: filter => set({ filter }),
  setRun: run => { try { if (run) localStorage.setItem(KEY, JSON.stringify(run)); else localStorage.removeItem(KEY); } catch { /* */ } set({ run }); },
}));
