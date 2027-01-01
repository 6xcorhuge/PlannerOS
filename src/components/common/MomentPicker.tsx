// Choisir un jour et une heure précis, sans fenêtre : un mois à toucher, deux molettes (heures, minutes de 5 en 5).
// Le choix s'applique en direct ; à l'appelant de l'afficher en grand.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useHaptics } from '@/hooks/useHaptics';
import { toLocalDateStr } from '@/lib/dateUtils';
import type { Slot } from '@/lib/slots';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
const ROW = 40;

export function MomentPicker({ value, onChange, color, onInk, sunday = false }: { value: Slot; onChange: (s: Slot) => void; color: string; onInk: string; sunday?: boolean }) {
  const { vibrateLight } = useHaptics();
  const today = toLocalDateStr();
  const [month, setMonth] = useState(() => ({ m: startOfMonth(parseISO(value.date)), dir: 1 }));
  const weekStartsOn = sunday ? 0 : 1;
  const days = useMemo(() => eachDayOfInterval({ start: startOfWeek(month.m, { weekStartsOn }), end: endOfWeek(endOfMonth(month.m), { weekStartsOn }) }), [month.m, weekStartsOn]);
  const go = (dir: 1 | -1) => { vibrateLight(); setMonth(x => ({ m: addMonths(x.m, dir), dir })); };
  const past = isSameMonth(month.m, new Date());
  const [h, min] = value.time.split(':');
  // Dernier choix connu : les deux molettes peuvent tourner en même temps sans s'effacer l'une l'autre
  const live = useRef(value);
  useLayoutEffect(() => { live.current = value; }, [value]);
  const put = (patch: { date?: string; h?: string; min?: string }) => {
    const [ch, cm] = live.current.time.split(':');
    live.current = { date: patch.date ?? live.current.date, time: `${patch.h ?? ch}:${patch.min ?? cm}` };
    onChange(live.current);
  };
  const arrow = 'flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-25';

  return (
    <div>
      <div className="flex h-11 items-center">
        <button type="button" onClick={() => go(-1)} disabled={past} aria-label="Mois précédent" className={arrow}><ChevronLeft size={21} /></button>
        <p className="flex-1 text-center text-[17px] font-semibold first-letter:uppercase" aria-live="polite">{format(month.m, 'MMMM yyyy', { locale: fr })}</p>
        <button type="button" onClick={() => go(1)} aria-label="Mois suivant" className={arrow}><ChevronRight size={21} /></button>
      </div>
      {/* Six rangées réservées : la fenêtre ne change pas de taille d'un mois à l'autre */}
      <div className="relative overflow-hidden" style={{ height: 6 * ROW }}>
        <AnimatePresence initial={false} mode="popLayout" custom={month.dir}>
          <motion.div key={format(month.m, 'yyyy-MM')} custom={month.dir} className="absolute inset-x-0 top-0 grid grid-cols-7"
            variants={{ in: (d: number) => ({ x: 60 * d, opacity: 0, filter: 'blur(6px)' }), on: { x: 0, opacity: 1, filter: 'blur(0px)' }, out: (d: number) => ({ x: -60 * d, opacity: 0, filter: 'blur(6px)' }) }}
            initial="in" animate="on" exit="out" transition={{ type: 'spring', stiffness: 300, damping: 32 }}>
            {days.map(d => {
              const key = toLocalDateStr(d), on = key === value.date, off = key < today;
              if (!isSameMonth(d, month.m)) return <span key={key} />;
              return (
                <button key={key} type="button" disabled={off} aria-pressed={on} aria-label={format(d, 'EEEE d MMMM', { locale: fr })} onClick={() => { vibrateLight(); put({ date: key }); }}
                  className="flex items-center justify-center text-[17px] tabular-nums disabled:opacity-30" style={{ height: ROW }}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: on ? color : 'transparent', color: on ? onInk : key === today ? 'var(--accent-ink)' : 'inherit', fontWeight: on || key === today ? 700 : 400, transition: 'background-color .2s, color .2s' }}>{format(d, 'd')}</span>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="relative mx-auto mt-1 flex w-[180px] items-center justify-center" style={{ height: 3 * ROW }}>
        <span aria-hidden className="absolute inset-x-0 rounded-2xl" style={{ top: ROW, height: ROW, backgroundColor: 'var(--glass-on)' }} />
        <Wheel label="Heure" list={HOURS} value={h} onChange={x => put({ h: x })} />
        <span aria-hidden className="relative pb-0.5 text-[22px] font-semibold">:</span>
        <Wheel label="Minutes" list={MINUTES} value={min} onChange={x => put({ min: x })} />
      </div>
    </div>
  );
}

/** Molette : défilement natif (élan d'iOS), aimanté sur chaque ligne */
function Wheel({ label, list, value, onChange }: { label: string; list: string[]; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const { vibrateLight } = useHaptics();
  const at = Math.max(0, list.indexOf(value));
  const last = useRef(at);
  // Position de départ seulement : ensuite, c'est le doigt qui décide
  useLayoutEffect(() => { if (ref.current) ref.current.scrollTop = last.current * ROW; }, []);
  const go = (i: number) => ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' });
  return (
    <div ref={ref} role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={Number(value)} aria-valuemin={0} aria-valuemax={Number(list[list.length - 1])} data-own-swipe
      onKeyDown={e => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (d) { e.preventDefault(); go(Math.max(0, Math.min(list.length - 1, last.current + d))); } }}
      onScroll={e => {
        const i = Math.max(0, Math.min(list.length - 1, Math.round(e.currentTarget.scrollTop / ROW)));
        if (i !== last.current) { last.current = i; vibrateLight(); onChange(list[i]); }
      }}
      className="no-scrollbar relative h-full w-[78px] snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none"
      style={{ WebkitMaskImage: 'linear-gradient(transparent, #000 38%, #000 62%, transparent)', maskImage: 'linear-gradient(transparent, #000 38%, #000 62%, transparent)', touchAction: 'pan-y' }}>
      <div style={{ height: ROW }} />
      {list.map((x, i) => (
        <button key={x} type="button" tabIndex={-1} onClick={() => go(i)} className="flex w-full snap-center items-center justify-center text-[22px] font-semibold tabular-nums" style={{ height: ROW }}>{x}</button>
      ))}
      <div style={{ height: ROW }} />
    </div>
  );
}
