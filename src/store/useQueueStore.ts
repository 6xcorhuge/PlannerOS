// État de la file (vue Cockpit) : ouverte en plein écran, filtre, chrono de la micro-tâche en cours,
// mode du minuteur (chrono libre ou pomodoro). Gardé en localStorage : survit à un rechargement.
import { create } from 'zustand';

export interface QueueRun { subId: string; taskId: string; startedAt: number }
export type TimerMode = 'chrono' | 'pomodoro';
export interface Pomodoro { work: number; rest: number }
/** Pomodoro en cours : phase, fin prévue (si ça tourne) ou temps restant (en pause) */
export interface PomoState { phase: 'work' | 'rest'; endsAt: number | null; leftMs: number }

interface QueueState {
  open: boolean;
  /** Filtre : id d'une liste (ou null = toute la file) */
  filter: string | null;
  /** Ouverte depuis le Focus d'une tâche de l'agenda : seulement ses étapes */
  onlyTaskId: string | null;
  /** Temps qui compte pour l'étape en cours (jamais pendant une pause pomodoro) */
  run: QueueRun | null;
  mode: TimerMode;
  pomo: Pomodoro;
  pomoState: PomoState | null;
  openQueue: (filter?: string | null, onlyTaskId?: string | null) => void;
  closeQueue: () => void;
  setFilter: (filter: string | null) => void;
  setRun: (run: QueueRun | null) => void;
  setMode: (mode: TimerMode) => void;
  setPomo: (pomo: Pomodoro) => void;
  setPomoState: (s: PomoState | null) => void;
}

const KEY = 'planneros:queue';
type Saved = Pick<QueueState, 'run' | 'mode' | 'pomo' | 'pomoState'>;
const read = (): Partial<Saved> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const saved = read();

export const useQueueStore = create<QueueState>((set, get) => {
  const persist = (patch: Partial<Saved>) => {
    set(patch);
    const { run, mode, pomo, pomoState } = get();
    try { localStorage.setItem(KEY, JSON.stringify({ run, mode, pomo, pomoState })); } catch { /* stockage plein ou privé */ }
  };
  return {
    open: false,
    filter: null,
    onlyTaskId: null,
    run: saved.run ?? null,
    mode: saved.mode ?? 'chrono',
    pomo: saved.pomo ?? { work: 25, rest: 5 },
    pomoState: saved.pomoState ?? null,
    openQueue: (filter = null, onlyTaskId = null) => set({ open: true, filter, onlyTaskId }),
    closeQueue: () => set({ open: false, onlyTaskId: null }),
    setFilter: filter => set({ filter }),
    setRun: run => persist({ run }),
    setMode: mode => persist({ mode, pomoState: null }),
    setPomo: pomo => persist({ pomo, pomoState: null }),
    setPomoState: pomoState => persist({ pomoState }),
  };
});
