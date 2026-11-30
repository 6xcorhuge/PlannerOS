// Feuilles de l'onglet Sport : séance du jour (programme générique),
// fiche programme, résumé d'un jour, modules à venir.
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Star } from 'lucide-react';
import { Sheet } from './Sheet';
import { useSportStore, type CapResult } from '@/sport/store';
import { EXERCISES, getLevel } from '@/sport/progression';
import {
  addDays, computeFireWeeks, computeFlame, computeProgress, isTrainingDay, parseKey,
} from '@/sport/logic';
import { EXERCISE_IDS, type ExerciseId, type Weekday } from '@/sport/types';
import { useHaptics } from '@/hooks/useHaptics';

export const RARITY = ['#8E9AA8', '#34C38F', '#3B82F6', '#A855F7', '#F97316'];
const ORANGE = '#F59E0B';
const WEEKDAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const WEEKDAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function frDate(k: string) {
  return parseKey(k).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function Stars({ n, size = 11 }: { n: number; size?: number }) {
  return (
    <span className="flex justify-center gap-[1px]">
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} size={size} fill={i <= n ? RARITY[n - 1] : '#3a2a20'} color={i <= n ? RARITY[n - 1] : '#3a2a20'} />
      ))}
    </span>
  );
}

// ---------- Séance du jour (programme générique) ----------
export function WorkoutSheet({ open, onClose, date, onDone }: {
  open: boolean; onClose: () => void; date: string; onDone: () => void;
}) {
  const state = useSportStore(s => s.state);
  const saveGenericSession = useSportStore(s => s.saveGenericSession);
  const setWorkout = useSportStore(s => s.setWorkout);
  const { vibrateLight, vibrateSuccess } = useHaptics();
  const [caps, setCaps] = useState<Partial<Record<ExerciseId, CapResult>>>({});

  // Reprend les Caps déjà saisis ce jour-là
  useEffect(() => {
    if (!open || !state) return;
    const init: Partial<Record<ExerciseId, CapResult>> = {};
    for (const e of state.starEvents) if (e.date === date && e.kind !== 'set') init[e.exercise] = e.kind;
    setCaps(init);
  }, [open, date, state]);

  if (!state) return null;
  const before = computeProgress(state.starEvents, addDays(date, -1));
  const done = !!state.days[date]?.workout;

  return (
    <Sheet open={open} onClose={onClose} title={done ? 'Séance faite 🔥' : 'Séance du jour'}>
      <p className="mb-3 text-sm text-[#b89a80]">
        Fais tes exercices de pratique. Si tu as tenté le Cap d'un exercice, dis s'il est réussi :
        2 réussites d'affilée = étoile suivante.
      </p>
      <div className="space-y-2.5">
        {EXERCISES.map(ex => {
          const p = before[ex.id];
          const level = getLevel(ex.id, p.stars);
          const r = caps[ex.id] ?? 'none';
          return (
            <div key={ex.id} className="rounded-2xl p-3" style={{ background: '#1f140d', border: `1px solid ${RARITY[p.stars - 1]}55` }}>
              <div className="flex items-center gap-3">
                <img src={`/sport/exercices/${ex.id}-${p.stars}.webp`} alt="" className="h-14 w-14 rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#f3e3d3]">{ex.name}</span>
                    <Stars n={p.stars} />
                  </div>
                  <p className="truncate text-xs text-[#b89a80]">{level.practice.join(' · ')}</p>
                  <p className="text-xs font-semibold" style={{ color: ORANGE }}>
                    Cap : {level.cap}{p.streak > 0 ? ` · ${p.streak}/2 réussi` : ''}
                  </p>
                </div>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                {([['none', 'Pas tenté'], ['success', 'Réussi ✓'], ['fail', 'Raté']] as const).map(([v, label]) => (
                  <button key={v} type="button"
                    onClick={() => { vibrateLight(); setCaps(c => ({ ...c, [ex.id]: v })); }}
                    className="rounded-xl py-2 text-xs font-semibold"
                    style={{
                      background: r === v ? (v === 'success' ? '#22C55E' : v === 'fail' ? '#EF4444' : '#5a4030') : '#2a1d14',
                      color: r === v ? '#fff' : '#b89a80',
                    }}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <motion.button type="button" whileTap={{ scale: 0.97 }}
        onClick={async () => { await saveGenericSession(date, caps); vibrateSuccess(); onDone(); onClose(); }}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-bold text-white"
        style={{ background: 'linear-gradient(90deg,#F97316,#F59E0B)', boxShadow: '0 6px 24px #F9731655' }}>
        <Check size={20} /> {done ? 'Mettre à jour la séance' : 'Séance faite'}
      </motion.button>
      {done && (
        <button type="button" onClick={async () => { await setWorkout(date, false); onClose(); }}
          className="mt-3 w-full py-2 text-sm text-[#b89a80]">
          Annuler la séance de ce jour
        </button>
      )}
    </Sheet>
  );
}

// ---------- Fiche programme ----------
export function ProgramSheet({ open, onClose, today }: { open: boolean; onClose: () => void; today: string }) {
  const state = useSportStore(s => s.state);
  const setTrainingDays = useSportStore(s => s.setTrainingDays);
  const setStars = useSportStore(s => s.setStars);
  const { vibrateLight } = useHaptics();

  const stats = useMemo(() => {
    if (!state) return null;
    let planned = 0, done = 0, best = 0, run = 0;
    for (let d = state.startDate; d <= today; d = addDays(d, 1)) {
      const training = isTrainingDay(d, state.schedule);
      const ok = !!state.days[d]?.workout;
      if (training && (d < today || ok)) planned++;
      if (ok) done++;
      if (training) { if (ok) { run++; best = Math.max(best, run); } else if (d < today) run = 0; }
    }
    return { planned, done, best, rate: planned ? Math.round((Math.min(done, planned) / planned) * 100) : 100 };
  }, [state, today]);

  if (!state || !stats) return null;
  const days = state.schedule[state.schedule.length - 1]?.days ?? [];
  const progress = computeProgress(state.starEvents);

  return (
    <Sheet open={open} onClose={onClose} title="Mon programme">
      <div className="rounded-2xl p-4" style={{ background: '#1f140d' }}>
        <p className="text-xs uppercase tracking-wider text-[#b89a80]">Programme actif</p>
        <p className="text-lg font-bold text-[#f3e3d3]">Street workout · 5 exercices × étoiles</p>
        <p className="mt-1 text-sm text-[#b89a80]">Depuis le {frDate(state.startDate)} · durée libre</p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {[
          ['Flamme', `${computeFlame(state, today)} j`],
          ['Record de flamme', `${stats.best} j`],
          ['Semaines en feu', String(computeFireWeeks(state, today))],
          ['Séances faites', `${stats.done} / ${stats.planned}`],
          ['Régularité', `${stats.rate} %`],
          ['Étoiles', `${EXERCISE_IDS.reduce((n, id) => n + progress[id].stars, 0)} / 25`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl p-3" style={{ background: '#1f140d' }}>
            <p className="text-xs text-[#b89a80]">{k}</p>
            <p className="text-xl font-bold" style={{ color: ORANGE }}>{v}</p>
          </div>
        ))}
      </div>

      <h3 className="mb-2 mt-5 text-sm font-bold text-[#f3e3d3]">Jours d'entraînement</h3>
      <div className="flex justify-between gap-1.5">
        {WEEKDAY_LETTERS.map((l, i) => {
          const on = days.includes(i as Weekday);
          return (
            <button key={i} type="button" aria-label={WEEKDAY_NAMES[i]} aria-pressed={on}
              onClick={() => {
                vibrateLight();
                const next = on ? days.filter(d => d !== i) : [...days, i as Weekday];
                if (next.length) void setTrainingDays(next);
              }}
              className="flex h-10 flex-1 items-center justify-center rounded-full text-sm font-bold"
              style={{ background: on ? '#F97316' : '#2a1d14', color: on ? '#fff' : '#b89a80' }}>
              {l}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-xs text-[#8a7060]">Le changement vaut à partir d'aujourd'hui : le passé n'est pas recalculé.</p>

      <h3 className="mb-2 mt-5 text-sm font-bold text-[#f3e3d3]">Niveaux</h3>
      <div className="space-y-1.5">
        {EXERCISES.map(ex => (
          <div key={ex.id} className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: '#1f140d' }}>
            <span className="text-sm text-[#f3e3d3]">{ex.name}</span>
            <div className="flex items-center gap-2">
              <button type="button" className="h-8 w-8 rounded-full bg-white/10 text-[#f3e3d3]"
                onClick={() => progress[ex.id].stars > 1 && void setStars(ex.id, progress[ex.id].stars - 1)}>−</button>
              <Stars n={progress[ex.id].stars} size={14} />
              <button type="button" className="h-8 w-8 rounded-full bg-white/10 text-[#f3e3d3]"
                onClick={() => progress[ex.id].stars < 5 && void setStars(ex.id, progress[ex.id].stars + 1)}>+</button>
            </div>
          </div>
        ))}
      </div>

      <button type="button" disabled
        className="mt-5 w-full rounded-2xl py-3.5 text-sm font-semibold text-[#8a7060]" style={{ background: '#2a1d14' }}>
        Changer de programme · Freeletics arrive bientôt
      </button>
    </Sheet>
  );
}

// ---------- Résumé d'un jour ----------
export function DaySheet({ date, onClose, today, onOpenWorkout }: {
  date: string | null; onClose: () => void; today: string; onOpenWorkout: (d: string) => void;
}) {
  const state = useSportStore(s => s.state);
  if (!state) return null;
  const d = date ?? today;
  const training = isTrainingDay(d, state.schedule);
  const done = !!state.days[d]?.workout;
  const caps = state.starEvents.filter(e => e.date === d && e.kind !== 'set');
  const name = (id: ExerciseId) => EXERCISES.find(e => e.id === id)?.name ?? id;
  return (
    <Sheet open={!!date} onClose={onClose} title={frDate(d).replace(/^./, c => c.toUpperCase())}>
      <p className="text-sm text-[#f3e3d3]">
        {done ? '🔥 Séance faite' : d < state.startDate ? 'Avant ton premier jour' : training
          ? (d < today ? '🧊 Séance prévue, pas faite' : d === today ? '💪 Séance prévue aujourd\'hui' : '📅 Séance prévue')
          : '😌 Jour de repos'}
      </p>
      {caps.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-[#b89a80]">
          {caps.map(c => <li key={c.id}>Cap {name(c.exercise)} : {c.kind === 'success' ? 'réussi ✓' : 'raté'}</li>)}
        </ul>
      )}
      <p className="mt-3 text-xs text-[#8a7060]">Repas et sommeil s'afficheront ici quand ces modules arriveront.</p>
      {d <= today && d >= state.startDate && (
        <button type="button" onClick={() => { onClose(); onOpenWorkout(d); }}
          className="mt-4 w-full rounded-2xl py-3 text-sm font-bold text-white" style={{ background: '#F97316' }}>
          {done ? 'Voir / modifier la séance' : 'Saisir la séance de ce jour'}
        </button>
      )}
    </Sheet>
  );
}

// ---------- Modules à venir ----------
export function SoonSheet({ what, onClose }: { what: null | 'frigo' | 'lit' | 'avatar'; onClose: () => void }) {
  const text = {
    frigo: ['Repas', 'Tes repas en 2 taps (quantité + contenu de l\'assiette) arrivent à l\'étape 5. Le frigo s\'allumera quand ta journée est validée.'],
    lit: ['Sommeil', 'Le matin : « 7 h ou plus ? ». Le lit et les médailles or / argent arrivent à l\'étape 5.'],
    avatar: ['Ton avatar', 'Bientôt : un prompt prêt à copier pour ChatGPT, l\'aide pour retirer le fond, puis ton personnage prendra la place de cette silhouette.'],
  } as const;
  const t = what ? text[what] : text.frigo;
  return (
    <Sheet open={!!what} onClose={onClose} title={t[0]}>
      <p className="text-sm leading-relaxed text-[#b89a80]">{t[1]}</p>
    </Sheet>
  );
}
