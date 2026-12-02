// Célébration après l'ajout d'une séance : la flamme de la semaine est un puzzle
// (une pièce par séance prévue). La pièce gagnée s'emboîte ; quand le puzzle est complet,
// la flamme s'embrase, le compteur de semaines défile et la semaine se coche. Puis la synthèse de l'IA.
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { Check, Sparkles } from 'lucide-react';
import { parseISO } from 'date-fns';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { useUnits } from '@/sport/useUnits';
import { toLocalDateStr } from '@/lib/dateUtils';
import { assignWorkouts, flame, isPlannedDate, mondayOf, weekDates, weekPieces } from '@/sport/plan';
import { workoutDate } from '@/sport/hevy';
import { coachSummary } from '@/sport/coach';
import { useHaptics } from '@/hooks/useHaptics';

const ORANGE = '#FF9F0A';
const FLAME_PATH = 'M50 4 C60 24 82 38 82 70 C82 98 66 116 50 116 C34 116 18 98 18 70 C18 50 30 40 38 28 C40 42 46 50 52 52 C50 36 44 20 50 4 Z';
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Une pièce de puzzle : bande verticale de la flamme, avec un tenon sur ses bords */
function piecePath(i: number, n: number) {
  const b = (k: number) => (k / n) * 100;
  const tab = (k: number) => (k % 2 ? 1 : -1) * 8;
  const down = (k: number) => (k === 0 ? `L 0 120` : `L ${b(k)} 54 C ${b(k) + tab(k)} 52 ${b(k) + tab(k)} 70 ${b(k)} 68 L ${b(k)} 120`);
  const up = (k: number) => (k === n ? `L 100 0` : `L ${b(k)} 68 C ${b(k) + tab(k)} 70 ${b(k) + tab(k)} 52 ${b(k)} 54 L ${b(k)} 0`);
  return `M ${b(i)} 0 ${down(i)} L ${b(i + 1)} 120 ${up(i + 1)} Z`;
}

function PuzzleFlame({ total, before, after, lit, complete }: { total: number; before: number; after: number; lit: boolean; complete: boolean }) {
  const n = Math.max(1, total);
  return (
    <motion.svg viewBox="0 0 100 120" width={150} height={180}
      animate={lit ? { scale: [1, 1.22, 1] } : {}} transition={{ duration: 0.6 }}>
      <defs>
        <clipPath id="flame-clip"><path d={FLAME_PATH} /></clipPath>
        <linearGradient id="flame-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFD60A" /><stop offset="55%" stopColor={ORANGE} /><stop offset="100%" stopColor="#FF453A" />
        </linearGradient>
      </defs>
      <g clipPath="url(#flame-clip)">
        {Array.from({ length: n }, (_, i) => {
          const placed = i < after;
          const fresh = i >= before && i < after;
          // Semaine qui se complète : tout reste gris jusqu'à l'embrasement
          const colored = placed && (!complete || lit);
          return (
            <motion.path key={i} d={piecePath(i, n)}
              fill={colored ? 'url(#flame-fill)' : placed ? '#636366' : '#3A3A3C'} stroke="#1C1C1E" strokeWidth={1.6}
              initial={fresh ? { y: -70, rotate: -18, opacity: 0 } : false}
              animate={{ y: 0, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.45 }}
              style={{ transformOrigin: '50% 50%' }} />
          );
        })}
        {/* Cœur de la flamme quand tout est en place */}
        {lit && (
          <motion.path d="M50 60 C58 72 64 80 64 92 C64 104 58 110 50 110 C42 110 36 104 36 92 C36 82 44 74 50 60 Z" fill="#FFF4D6"
            initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}
            style={{ transformOrigin: '50% 90%' }} />
        )}
      </g>
      <path d={FLAME_PATH} fill="none" stroke={lit || (after && !complete) ? ORANGE : '#48484A'} strokeWidth={1.2} strokeOpacity={0.6} />
    </motion.svg>
  );
}

/** Étincelles au moment où la flamme s'embrase */
function Burst() {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return (
          <motion.span key={i} className="absolute h-2 w-2 rounded-full" style={{ backgroundColor: i % 2 ? ORANGE : '#FFD60A' }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.5 }}
            animate={{ x: Math.cos(a) * 120, y: Math.sin(a) * 120, opacity: [0, 1, 0], scale: [0.5, 1.2, 0.3] }}
            transition={{ duration: 0.9, ease: 'easeOut' }} />
        );
      })}
    </div>
  );
}

export function FlameCelebration() {
  const accent = useAppStore(s => s.settings.accentColor);
  const { celebration, celebrate, plan, workouts, templates, addMessages, seen } = useSportStore(useShallow(s => ({
    celebration: s.celebration, celebrate: s.celebrate, plan: s.plan, workouts: s.workouts, templates: s.templates,
    addMessages: s.addMessages, seen: s.seen,
  })));
  const { units } = useUnits();
  const { vibrateMedium, vibrateSuccess } = useHaptics();
  const [summary, setSummary] = useState<{ text: string; error?: boolean } | null>(null);
  // Déroulé : la pièce tombe (0), s'emboîte (1), la flamme s'embrase si la semaine est complète (2)
  const [phase, setPhase] = useState(0);
  const today = toLocalDateStr();

  const data = useMemo(() => {
    if (!celebration) return null;
    const unit = units.find(u => celebration.unitIds.includes(u.id));
    if (!unit) return null;
    const { byPlanned } = assignWorkouts(plan, units);
    const coveredDate = [...byPlanned.entries()].find(([, w]) => w.id === unit.id)?.[0] ?? null;
    const monday = toLocalDateStr(mondayOf(parseISO(coveredDate ?? workoutDate(unit))));
    const pieces = weekPieces(plan, units, monday);
    const newPiece = !!coveredDate;
    const after = pieces.count;
    const before = newPiece ? after - 1 : after;
    const complete = newPiece && pieces.total > 0 && after === pieces.total;
    const fl = flame(plan, units, today);
    return { unit, monday, pieces, before, after, complete, count: fl.count, coveredDate };
    // Figé à l'ouverture : la suite (synchro, etc.) ne doit pas rejouer l'animation
  }, [celebration?.at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vibrations aux moments forts
  useEffect(() => {
    if (!data) return;
    setPhase(0);
    const t: number[] = [window.setTimeout(() => setPhase(1), 900)];
    if (data.after > data.before) t.push(window.setTimeout(vibrateMedium, 900));
    if (data.complete) t.push(window.setTimeout(() => setPhase(2), 1400), window.setTimeout(vibrateSuccess, 1400), window.setTimeout(vibrateSuccess, 2000));
    return () => t.forEach(clearTimeout);
  }, [data, vibrateMedium, vibrateSuccess]);

  // Synthèse de l'IA, rangée aussi dans les messages
  useEffect(() => {
    if (!data) return;
    setSummary(null);
    let cancelled = false;
    coachSummary(data.unit, workouts, templates, { done: data.after, total: data.pieces.total })
      .then(text => {
        if (cancelled) return;
        setSummary({ text });
        addMessages([{ id: `ai-${data.unit.id}-${Date.now()}`, at: Date.now(), kind: 'ai', text, exerciseKey: '', read: true, title: data.unit.title, workoutId: data.unit.id }], seen ?? []);
      })
      .catch(err => !cancelled && setSummary({ text: err instanceof Error ? err.message : 'Analyse impossible', error: true }));
    return () => { cancelled = true; };
  }, [celebration?.at]); // eslint-disable-line react-hooks/exhaustive-deps

  const remaining = data ? data.pieces.total - data.after : 0;
  const shown = data ? (data.complete && phase < 2 ? Math.max(0, data.count - 1) : data.count) : 0;
  const weekDays = data ? weekDates(parseISO(data.monday)) : [];

  return createPortal(
    <AnimatePresence>
      {data && (
        <motion.div className="fixed inset-0 z-[80] flex flex-col items-center overflow-y-auto px-6 pb-safe pt-safe"
          style={{ backgroundColor: '#111113' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="relative mt-16 flex flex-col items-center">
            {phase === 2 && <Burst />}
            <PuzzleFlame total={data.pieces.total} before={data.before} after={data.after} lit={phase === 2} complete={data.complete} />

            {/* Compteur de semaines en feu */}
            <div className="relative mt-2 h-[64px] w-40 overflow-hidden text-center">
              <AnimatePresence initial={false}>
                <motion.p key={phase === 2 ? 'after' : 'before'}
                  className="absolute inset-x-0 top-0 text-[56px] font-extrabold leading-[64px] tabular-nums"
                  style={{ color: phase === 2 || (!data.complete && data.count > 0) ? ORANGE : '#636366' }}
                  initial={{ y: 64 }} animate={{ y: 0 }} exit={{ y: -64 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 26, delay: phase === 2 ? 0.15 : 0 }}>
                  {shown}
                </motion.p>
              </AnimatePresence>
            </div>
            <p className="text-lg font-bold" style={{ color: phase === 2 || !data.complete ? ORANGE : '#8E8E93' }}>semaine{shown > 1 ? 's' : ''} en feu</p>
            <motion.p className="mt-2 min-h-[40px] text-center text-sm" style={{ color: 'rgba(255,255,255,0.75)' }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
              {data.complete && phase < 2 ? '\u00a0' : data.complete ? 'Toutes les séances prévues sont faites : la semaine est en feu !'
                : data.after > data.before ? `Pièce ${data.after}/${data.pieces.total} posée. Encore ${remaining} séance${remaining > 1 ? 's' : ''} pour enflammer la semaine.`
                : 'Séance ajoutée. Elle ne compte pas dans le puzzle (pas une séance prévue).'}
            </motion.p>
          </div>

          {/* La semaine, jour par jour */}
          <div className="relative mt-6 flex w-full max-w-sm justify-between">
            {/* Semaine complète : une barre de feu relie les jours */}
            {phase === 2 && (
              <motion.div className="absolute left-4 top-[30px] h-2 rounded-full" style={{ backgroundColor: `${ORANGE}55` }}
                initial={{ width: 0 }} animate={{ width: 'calc(100% - 32px)' }} transition={{ duration: 0.7, ease: 'easeOut', delay: 0.2 }} />
            )}
            {weekDays.map((d, i) => {
              const planned = isPlannedDate(plan, d);
              const isNew = data.after > data.before && d === data.coveredDate;
              const done = data.pieces.done.includes(d) && (!isNew || phase >= 1);
              return (
                <div key={d} className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-semibold" style={{ color: d === today ? ORANGE : 'rgba(255,255,255,0.6)' }}>{LETTERS[i]}</span>
                  <motion.span key={phase === 2 ? 'lit' : 'base'} className="relative flex h-8 w-8 items-center justify-center rounded-full"
                    initial={false}
                    animate={{ backgroundColor: done ? ORANGE : 'rgba(255,255,255,0)', scale: done ? [1, 1.25, 1] : 1 }}
                    transition={{ delay: phase === 2 ? 0.2 + i * 0.08 : 0, duration: 0.35 }}
                    style={{ boxShadow: planned && !done ? `inset 0 0 0 2px ${accent}` : 'none', opacity: planned || done ? 1 : 0.35 }}>
                    {done ? <Check size={16} strokeWidth={3.5} color="#FFFFFF" /> : !planned ? <span className="h-1.5 w-1.5 rounded-full bg-white/40" /> : null}
                  </motion.span>
                </div>
              );
            })}
          </div>

          {/* Synthèse de l'IA */}
          <motion.div className="mt-8 w-full max-w-sm rounded-2xl p-4" style={{ backgroundColor: '#1C1C1E' }}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.1 }}>
            <p className="flex items-center gap-2 text-sm font-semibold" style={{ color: '#FFFFFF' }}>
              <Sparkles size={16} color={ORANGE} /> Analyse de ta séance · {data.unit.title}
            </p>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed" style={{ color: summary?.error ? '#F27979' : 'rgba(255,255,255,0.85)' }}>
              {summary ? summary.text : 'Ton coach analyse ta séance…'}
            </p>
          </motion.div>

          <motion.button type="button" onClick={() => celebrate(null)}
            className="mb-8 mt-6 w-full max-w-sm rounded-2xl py-4 text-[15px] font-bold text-white"
            style={{ backgroundColor: accent }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.3 }}>
            Continuer
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
