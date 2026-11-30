// Onglet Sport : l'écran d'accueil de Foyerr (flamme, semaine, programme, pièce).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings2, ChevronRight } from 'lucide-react';
import { useSportStore } from '@/sport/store';
import { EXERCISES } from '@/sport/progression';
import {
  addDays, computeCoins, computeFireWeeks, computeFlame, computeProgress, dateKey, dayRing,
  isTrainingDay, mondayOf, weekLabel, type DayRing,
} from '@/sport/logic';
import { useHaptics } from '@/hooks/useHaptics';
import { DaySheet, ProgramSheet, RARITY, SoonSheet, Stars, WorkoutSheet } from './SportSheets';

const ORANGE = '#F59E0B';
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function useToday() {
  const [today, setToday] = useState(() => dateKey(new Date()));
  useEffect(() => {
    const tick = () => setToday(dateKey(new Date()));
    const id = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return today;
}

/** Tap + appui long (≈ 0,65 s) sur le même élément */
function usePress(onTap: () => void, onLong?: () => void) {
  const timer = useRef<number | null>(null);
  const longFired = useRef(false);
  const start = () => {
    longFired.current = false;
    if (!onLong) return;
    timer.current = window.setTimeout(() => { longFired.current = true; onLong(); }, 650);
  };
  const cancel = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
  return {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => { if (!longFired.current) onTap(); },
  };
}

function Ring({ state, letter, isToday, onClick }: { state: DayRing; letter: string; isToday: boolean; onClick: () => void }) {
  const done = state === 'done';
  const missed = state === 'missed';
  const dim = state === 'before-start';
  return (
    <button type="button" onClick={onClick} aria-label={letter}
      className="relative flex aspect-square flex-1 items-center justify-center"
      style={{ opacity: dim ? 0.35 : 1, maxWidth: 52 }}>
      {state === 'training-upcoming' && (
        <span className="absolute inset-0 rounded-full" style={{ border: '2px dashed #8a6a55' }} />
      )}
      {done && (
        <motion.span className="absolute -inset-1 rounded-full"
          style={{ background: 'radial-gradient(circle, #F9731688 0%, #F9731600 70%)' }}
          animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 1.6, repeat: Infinity }} />
      )}
      <span className="absolute inset-[5px] rounded-full"
        style={{
          border: `2px solid ${done ? '#F97316' : missed ? '#7DD3FC' : state === 'training-today' ? '#F97316' : '#4a372b'}`,
          background: done ? 'radial-gradient(circle at 50% 70%, #F59E0B 0%, #EA580C 55%, #7c2d12 100%)'
            : missed ? 'linear-gradient(160deg,#bae6fd55,#0c4a6e88)' : '#120b07',
          boxShadow: missed ? 'inset 0 0 8px #e0f2fe88' : undefined,
        }} />
      <span className="relative text-lg font-black"
        style={{ color: done ? '#fff7ed' : isToday ? ORANGE : missed ? '#e0f2fe' : '#e8d6c6', fontFamily: 'Impact, "Arial Narrow", sans-serif' }}>
        {letter}
      </span>
    </button>
  );
}

function FireParticles() {
  return (
    <div className="pointer-events-none absolute inset-x-[15%] bottom-[4%] flex justify-between">
      {[0, 1, 2, 3, 4].map(i => (
        <motion.span key={i} className="text-xl"
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: [-2, -26], opacity: [0, 1, 0], scale: [0.8, 1.1, 0.6] }}
          transition={{ duration: 1.4 + (i % 3) * 0.3, repeat: Infinity, delay: i * 0.25 }}>
          🔥
        </motion.span>
      ))}
    </div>
  );
}

function RoomObject({ children, label, className, style, onTap, onLong }: {
  children: ReactNode; label: string; className: string; style?: React.CSSProperties;
  onTap: () => void; onLong?: () => void;
}) {
  const press = usePress(onTap, onLong);
  return (
    <motion.button type="button" aria-label={label} whileTap={{ scale: 0.96 }}
      className={`absolute select-none ${className}`} style={{ touchAction: 'manipulation', WebkitTouchCallout: 'none', ...style }} {...press}>
      {children}
    </motion.button>
  );
}

export function SportScreen() {
  const state = useSportStore(s => s.state);
  const load = useSportStore(s => s.load);
  const setFlameMode = useSportStore(s => s.setFlameMode);
  const setWorkout = useSportStore(s => s.setWorkout);
  const { vibrateLight, vibrateMedium, vibrateSuccess } = useHaptics();
  const today = useToday();

  const [weekOffset, setWeekOffset] = useState(0);
  const [workoutDate, setWorkoutDate] = useState<string | null>(null);
  const [programOpen, setProgramOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  const [soon, setSoon] = useState<null | 'frigo' | 'lit' | 'avatar'>(null);
  const [celebrate, setCelebrate] = useState(false);
  const flameDragY = useRef<number | null>(null);

  useEffect(() => { if (!state) void load(); }, [state, load]);

  const derived = useMemo(() => {
    if (!state) return null;
    return {
      flame: computeFlame(state, today),
      weeks: computeFireWeeks(state, today),
      coins: computeCoins(state, today),
      progress: computeProgress(state.starEvents),
      trainingToday: isTrainingDay(today, state.schedule),
      doneToday: !!state.days[today]?.workout,
    };
  }, [state, today]);

  // Pas avant la semaine du premier jour
  const maxOffset = state ? Math.max(0, Math.round((new Date(mondayOf(today)).getTime() - new Date(mondayOf(state.startDate)).getTime()) / (7 * 864e5))) : 0;

  if (!state || !derived) return <div className="h-full" style={{ background: '#0b0604' }} />;

  const monday = addDays(mondayOf(today), -7 * weekOffset);
  const headerDate = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  const weeksMode = state.flameMode === 'weeks';

  const toggleFlame = () => { vibrateLight(); void setFlameMode(weeksMode ? 'days' : 'weeks'); };
  const celebrateNow = () => { setCelebrate(true); window.setTimeout(() => setCelebrate(false), 1800); };

  return (
    <div className="relative flex h-full flex-col overflow-hidden pb-[calc(env(safe-area-inset-bottom)+84px)]"
      style={{ background: 'radial-gradient(120% 60% at 50% 10%, #3a1d0b 0%, #160b05 45%, #0b0604 100%)' }}>

      {/* En-tête */}
      <div className="relative px-4 pt-safe">
        <p className="pt-3 text-center text-[22px] font-black tracking-wide text-[#b9a597]" style={{ fontFamily: 'system-ui', letterSpacing: '0.06em' }}>
          {headerDate}
        </p>
        <button type="button" onClick={() => setProgramOpen(true)} aria-label="Réglages du programme"
          className="absolute left-4 top-[calc(max(12px,env(safe-area-inset-top))+56px)] flex h-11 w-11 items-center justify-center rounded-full">
          <Settings2 size={26} color="#9a8576" />
        </button>
        <button type="button" onClick={() => setProgramOpen(true)} aria-label={`${derived.coins} pièces`}
          className="absolute right-4 top-[calc(max(12px,env(safe-area-inset-top))+52px)] flex items-center gap-1.5 rounded-full px-2 py-1">
          <span className="h-5 w-5 rounded-full" style={{ background: 'radial-gradient(circle at 35% 35%, #fde68a, #d4a017)' }} />
          <span className="text-xl font-black" style={{ color: '#E9B949', fontFamily: 'Impact, sans-serif' }}>{derived.coins}</span>
        </button>

        {/* Flamme : tap ou glisser vers le bas = jours ↔ semaines */}
        <button type="button" onClick={toggleFlame}
          onPointerDown={e => { flameDragY.current = e.clientY; }}
          onPointerUp={e => { if (flameDragY.current !== null && e.clientY - flameDragY.current > 30) { flameDragY.current = null; toggleFlame(); } }}
          className="mx-auto mt-2 flex flex-col items-center" style={{ touchAction: 'none' }}>
          <AnimatePresence mode="wait">
            <motion.div key={state.flameMode} initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }}
              className="flex items-center gap-1">
              <img src="/sport/flamme.webp" alt="" className="h-24 w-auto" draggable={false}
                style={{ filter: derived.flame === 0 && !weeksMode ? 'grayscale(0.8) brightness(0.6)' : undefined }} />
              {weeksMode && derived.weeks === 0 ? (
                <span className="max-w-[190px] text-center text-xl font-bold leading-tight text-[#cdb59f]">
                  Tiens la semaine pour allumer la flamme
                </span>
              ) : (
                <span className="text-[92px] font-black leading-none" style={{ color: ORANGE, fontFamily: 'Impact, "Arial Narrow", sans-serif' }}>
                  {weeksMode ? derived.weeks : derived.flame}
                </span>
              )}
            </motion.div>
          </AnimatePresence>
          <span className="-mt-1 text-lg text-[#cdb59f]">
            {weeksMode
              ? (derived.weeks === 1 ? 'semaine de feu d’affilée' : 'semaines de feu d’affilée')
              : (derived.flame === 1 ? 'jour de feu d’affilée' : 'jours de feu d’affilée')}
          </span>
        </button>
      </div>

      {/* Semaine (swipe vers la droite = semaine précédente) */}
      <div className="mt-3 px-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold tracking-[0.2em] text-[#9a8576]">{weekLabel(weekOffset).toUpperCase()}</span>
          {weekOffset > 0 && (
            <button type="button" onClick={() => { vibrateLight(); setWeekOffset(0); }}
              className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: '#F9731633', color: ORANGE }}>
              Aujourd'hui
            </button>
          )}
        </div>
        <motion.div key={weekOffset} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.35}
          initial={{ opacity: 0.4 }} animate={{ opacity: 1 }}
          onDragEnd={(_, info) => {
            if (info.offset.x > 60 && weekOffset < maxOffset) { vibrateLight(); setWeekOffset(o => o + 1); }
            else if (info.offset.x < -60 && weekOffset > 0) { vibrateLight(); setWeekOffset(o => o - 1); }
            else if (Math.abs(info.offset.x) > 60) vibrateLight();
          }}
          className="flex justify-between gap-1" style={{ touchAction: 'pan-y' }}>
          {LETTERS.map((l, i) => {
            const d = addDays(monday, i);
            return <Ring key={d} letter={l} isToday={d === today} state={dayRing(state, d, today)}
              onClick={() => { vibrateLight(); setDayOpen(d); }} />;
          })}
        </motion.div>
      </div>

      {/* Programme : 5 exercices + Voir le programme */}
      <div className="mt-4 flex items-stretch gap-1.5 px-3">
        {EXERCISES.map(ex => {
          const s = derived.progress[ex.id].stars;
          return (
            <button key={ex.id} type="button" onClick={() => setWorkoutDate(today)}
              className="flex min-w-0 flex-1 flex-col items-center rounded-2xl pb-1.5 pt-1"
              style={{ background: 'linear-gradient(180deg,#2c2522,#16110e)', border: `2px solid ${RARITY[s - 1]}aa`, boxShadow: `0 0 12px ${RARITY[s - 1]}44` }}>
              <img src={`/sport/exercices/${ex.id}-${s}.webp`} alt="" className="aspect-square w-full rounded-xl object-contain" draggable={false} />
              <span className="mt-0.5 w-full truncate px-0.5 text-center text-[11px] font-black text-[#f3e3d3]" style={{ fontFamily: 'Impact, "Arial Narrow", sans-serif' }}>{ex.name}</span>
              <Stars n={s} size={8} />
            </button>
          );
        })}
        <button type="button" onClick={() => { vibrateLight(); setProgramOpen(true); }}
          className="flex w-11 flex-shrink-0 flex-col items-center justify-center gap-1 rounded-2xl"
          style={{ background: '#2a1a10', border: '1px solid #F9731666' }} aria-label="Voir le programme">
          <span className="text-[10px] font-bold leading-tight text-[#f3c99a]" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>Voir le programme</span>
          <ChevronRight size={16} color={ORANGE} />
        </button>
      </div>

      <div className="mx-6 mt-4 h-px" style={{ background: 'linear-gradient(90deg,transparent,#7c3f1a,transparent)' }} />

      {/* La pièce */}
      <div className="relative mx-auto mt-1 w-full min-h-0 flex-1" style={{ maxWidth: 440 }}>
        <RoomObject label="Frigo : repas" className="left-[4%] top-[3%] h-[46%]" onTap={() => setSoon('frigo')}>
          <img src="/sport/frigo-normal.webp" alt="" className="h-full w-auto" draggable={false} />
        </RoomObject>

        <RoomObject label="Lit : sommeil" className="right-[3%] top-[8%] h-[38%]" onTap={() => setSoon('lit')}>
          <img src="/sport/lit-vide.webp" alt="" className="h-full w-auto" draggable={false} />
        </RoomObject>

        {/* Silhouette à remplacer par l'avatar */}
        <RoomObject label="Ajouter ton avatar" className="right-[7%] top-0 h-[56%]" onTap={() => setSoon('avatar')}>
          <svg viewBox="0 0 100 230" className="h-full w-auto" fill="none" stroke="#c9a68a" strokeWidth="2.5" strokeDasharray="6 6" strokeLinecap="round">
            <circle cx="50" cy="26" r="17" />
            <path d="M28 58 Q50 48 72 58 L80 112 Q76 118 70 112 L68 92 L66 140 L64 222 L54 222 L51 150 L49 150 L46 222 L36 222 L34 140 L32 92 L30 112 Q24 118 20 112 Z" />
          </svg>
          <span className="absolute inset-x-[-10%] top-[40%] rounded-md bg-black/55 py-0.5 text-center text-[10px] font-bold leading-tight text-[#f3dcc5]">Ajoute<br />ton avatar</span>
        </RoomObject>

        {/* Coin sport : banc + baskets */}
        <RoomObject label={derived.doneToday ? 'Séance faite' : 'Lancer la séance du jour'}
          className="bottom-[2%] left-1/2 h-[50%] -translate-x-1/2"
          onTap={() => { vibrateLight(); setWorkoutDate(today); }}
          onLong={() => {
            vibrateMedium();
            void setWorkout(today, !derived.doneToday);
            if (!derived.doneToday) { vibrateSuccess(); celebrateNow(); }
          }}>
          {derived.doneToday && (
            <motion.span className="absolute -inset-[8%] rounded-full"
              style={{ background: 'radial-gradient(circle, #F9731666 0%, #F9731600 65%)' }}
              animate={{ opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.8, repeat: Infinity }} />
          )}
          <img src={derived.trainingToday || derived.doneToday ? '/sport/banc-entrainement.webp' : '/sport/banc-repos.webp'}
            alt="" className="relative h-full w-auto" draggable={false}
            style={{ filter: derived.trainingToday || derived.doneToday ? undefined : 'brightness(0.75)' }} />
          {derived.doneToday && <FireParticles />}
          {!derived.doneToday && derived.trainingToday && (
            <motion.span className="pointer-events-none absolute inset-x-[10%] bottom-0 h-[30%] rounded-full"
              style={{ background: 'radial-gradient(ellipse, #F59E0B55 0%, #F59E0B00 70%)' }}
              animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 2.2, repeat: Infinity }} />
          )}
        </RoomObject>
      </div>

      <p className="mt-1 hidden text-center text-xs text-[#7a6252]">
        {derived.doneToday ? 'Séance du jour faite 🔥' : derived.trainingToday ? 'Touche le banc pour ta séance · appui long pour la valider' : 'Jour de repos · touche le banc pour une séance libre'}
      </p>

      {/* Célébration */}
      <AnimatePresence>
        {celebrate && (
          <motion.div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div initial={{ scale: 0.5 }} animate={{ scale: [0.5, 1.15, 1] }} className="text-center">
              <div className="text-7xl">🔥</div>
              <p className="mt-2 text-2xl font-black text-[#fde68a]" style={{ fontFamily: 'Impact, sans-serif' }}>Séance faite !</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <WorkoutSheet open={!!workoutDate} date={workoutDate ?? today} onClose={() => setWorkoutDate(null)}
        onDone={() => { if (workoutDate === today) celebrateNow(); }} />
      <ProgramSheet open={programOpen} onClose={() => setProgramOpen(false)} today={today} />
      <DaySheet date={dayOpen} today={today} onClose={() => setDayOpen(null)} onOpenWorkout={d => setWorkoutDate(d)} />
      <SoonSheet what={soon} onClose={() => setSoon(null)} />
    </div>
  );
}
