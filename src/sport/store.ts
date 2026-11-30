// État de l'onglet Sport : chargé depuis IndexedDB, écrit à chaque action.
import { create } from 'zustand';
import { db } from '@/lib/db';
import { dateKey } from './logic';
import { DEFAULT_TRAINING_DAYS, type ExerciseId, type SportState, type Weekday } from './types';

function freshState(): SportState {
  const today = dateKey(new Date());
  return {
    version: 1,
    programId: 'generic',
    startDate: today,
    schedule: [{ from: today, days: DEFAULT_TRAINING_DAYS }],
    days: {},
    starEvents: [],
    flameMode: 'days',
    updatedAt: Date.now(),
  };
}

export type CapResult = 'none' | 'success' | 'fail';

interface SportStore {
  state: SportState | null;
  load: () => Promise<void>;
  setWorkout: (date: string, done: boolean) => Promise<void>;
  /** Enregistre la séance générique : résultat des Caps + séance faite */
  saveGenericSession: (date: string, caps: Partial<Record<ExerciseId, CapResult>>) => Promise<void>;
  setFlameMode: (mode: 'days' | 'weeks') => Promise<void>;
  setTrainingDays: (days: Weekday[]) => Promise<void>;
  setStars: (exercise: ExerciseId, stars: number) => Promise<void>;
}

async function persist(state: SportState) {
  await db.sport.put({ id: 'state', data: state });
}

export const useSportStore = create<SportStore>((set, get) => {
  const update = async (fn: (s: SportState) => SportState) => {
    const cur = get().state ?? freshState();
    const next = { ...fn(cur), updatedAt: Date.now() };
    set({ state: next });
    await persist(next);
  };
  const nextEventId = (s: SportState) => s.starEvents.reduce((m, e) => Math.max(m, e.id), 0) + 1;

  return {
    state: null,
    load: async () => {
      const row = await db.sport.get('state');
      if (row?.data) set({ state: row.data as SportState });
      else {
        const s = freshState();
        set({ state: s });
        await persist(s);
      }
    },
    setWorkout: (date, done) =>
      update(s => ({ ...s, days: { ...s.days, [date]: { workout: done, workoutAt: done ? Date.now() : undefined } } })),
    saveGenericSession: (date, caps) =>
      update(s => {
        let id = nextEventId(s);
        const events = [...s.starEvents];
        for (const [exercise, r] of Object.entries(caps) as [ExerciseId, CapResult][]) {
          // Une seule tentative par exercice et par jour : la dernière saisie l'emporte
          const idx = events.findIndex(e => e.date === date && e.exercise === exercise && e.kind !== 'set');
          if (idx >= 0) events.splice(idx, 1);
          if (r === 'success' || r === 'fail') events.push({ id: id++, date, exercise, kind: r, stars: null });
        }
        return { ...s, starEvents: events, days: { ...s.days, [date]: { workout: true, workoutAt: Date.now() } } };
      }),
    setFlameMode: mode => update(s => ({ ...s, flameMode: mode })),
    setTrainingDays: days =>
      update(s => {
        const today = dateKey(new Date());
        const schedule = s.schedule.filter(e => e.from < today);
        return { ...s, schedule: [...schedule, { from: today, days: [...days].sort() as Weekday[] }] };
      }),
    setStars: (exercise, stars) =>
      update(s => ({
        ...s,
        starEvents: [...s.starEvents, { id: nextEventId(s), date: dateKey(new Date()), exercise, kind: 'set', stars }],
      })),
  };
});
