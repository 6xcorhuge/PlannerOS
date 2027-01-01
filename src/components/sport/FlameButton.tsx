// Rond de la flamme, en bas à gauche du Sport : même place et même taille que « Revenir à aujourd'hui » dans l'Agenda.
// Au centre, les semaines en feu ; autour, un trait par séance prévue cette semaine, allumé dès qu'elle est faite.
import { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { motion } from 'framer-motion';
import { useSportStore } from '@/sport/useSportStore';
import { applyGroups } from '@/sport/groups';
import { flame, mondayOf, weekDates, weekPieces } from '@/sport/plan';
import { toLocalDateStr } from '@/lib/dateUtils';

const FLAME = '#FF9F0A';
const R = 23.5, TURN = 2 * Math.PI * R;
/** Vide entre deux traits (px), bouts arrondis compris */
const GAP = 6.5;

export function FlameButton({ onOpen }: { onOpen: () => void }) {
  const workouts = useSportStore(s => s.workouts), plan = useSportStore(s => s.plan);
  const today = toLocalDateStr();
  const { pieces, count } = useMemo(() => {
    const units = applyGroups(workouts, plan.groups);
    return { pieces: weekPieces(plan, units, weekDates(mondayOf(new Date(`${today}T12:00`)))), count: flame(plan, units, today).count };
  }, [workouts, plan, today]);
  const { total } = pieces, one = total === 1, dash = one ? TURN : TURN / total - GAP;
  return (
    <motion.button type="button" whileTap={{ scale: 1.12 }} onClick={onOpen}
      aria-label={`Flamme : ${count} semaine${count > 1 ? 's' : ''}${total ? `, ${pieces.count} séance${pieces.count > 1 ? 's' : ''} sur ${total} cette semaine` : ''}`}
      className="pointer-events-auto absolute left-6 top-0 h-[52px] w-[52px]" style={{ color: count ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
      <span className="glass flex h-full w-full flex-col items-center justify-center rounded-full">
        <Flame size={15} strokeWidth={2.2} color={count ? FLAME : 'currentColor'} fill={count ? FLAME : 'none'} aria-hidden />
        <span className="mt-px text-[17px] font-semibold leading-none tabular-nums">{count}</span>
      </span>
      {total > 0 && (
        <svg viewBox="0 0 52 52" className="pointer-events-none absolute inset-0 -rotate-90" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <circle key={i} cx={26} cy={26} r={R} fill="none" strokeWidth={3} strokeLinecap="round"
              stroke={i < pieces.count ? FLAME : 'var(--glass-on)'} strokeDasharray={`${dash} ${TURN}`}
              strokeDashoffset={one ? 0 : -(i * TURN / total + GAP / 2)} style={{ transition: 'stroke .6s ease' }} />
          ))}
        </svg>
      )}
    </motion.button>
  );
}
