// Replanifier : une tâche en retard à la fois, comme le Focus. Le nouveau moment en grand, trois propositions,
// ou un jour et une heure précis (la barre en verre s'étire en calendrier). Tout s'annule ; plus de suppression en glissant.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { format, isToday, isTomorrow, isYesterday, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, animate, type PanInfo } from 'framer-motion';
import { ArrowRight, CalendarDays, Check, Inbox, Trash2, Undo2, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { playSwipeSound } from '@/lib/audio';
import { ink, onColor } from '@/lib/contrast';
import { isOverdue, replannedElsewhere } from '@/lib/reminders';
import { clashAt, suggestSlots, type Slot } from '@/lib/slots';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import { MomentPicker } from '@/components/common/MomentPicker';
import { Big, Glass, GLASS, GLIDE, SOFT } from '@/components/focus/FocusStage';
import type { TaskItem } from '@/types';

const dayName = (date: string) => {
  const d = parseISO(date);
  const s = isToday(d) ? "aujourd'hui" : isTomorrow(d) ? 'demain' : isYesterday(d) ? 'hier' : format(d, 'EEEE d MMMM', { locale: fr });
  return s[0].toUpperCase() + s.slice(1);
};
const chipName = (s: Slot) => (isToday(parseISO(s.date)) ? s.time : `${isTomorrow(parseISO(s.date)) ? 'Demain' : format(parseISO(s.date), 'EEE d', { locale: fr })} ${s.time}`);
const isPast = (s: Slot) => new Date(`${s.date}T${s.time}:00`).getTime() < Date.now() - 60_000;
const same = (a: Slot, b: Slot) => a.date === b.date && a.time === b.time;
const PANEL_H = 44 + 240 + 4 + 120 + 12 + 52 + 24;

export function RescheduleScreen({ onClose }: { onClose: () => void }) {
  const { tasks, settings } = useAppStore(useShallow(s => ({ tasks: s.tasks, settings: s.settings })));
  const { vibrateLight, vibrateMedium, vibrateSuccess } = useHaptics();
  const reduced = useReducedMotion();
  const [now] = useState(() => new Date());

  // Traitées ici : retirées par leur identifiant (un index ferait sauter la suivante)
  const [handled, setHandled] = useState<{ id: string; color: string }[]>([]);
  const pending = useMemo(() => tasks
    .filter(t => isOverdue(t, new Date(), settings) && !replannedElsewhere(t, tasks) && !handled.some(h => h.id === t.id))
    // La plus récente d'abord : c'est celle qu'on a en tête
    .sort((a, b) => `${b.date}${b.startTime ?? ''}`.localeCompare(`${a.date}${a.startTime ?? ''}`)), [tasks, settings, handled]);
  const task: TaskItem | undefined = pending[0];

  const slots = useMemo(() => (task ? suggestSlots(tasks, task, now) : []), [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState<{ id: string; slot: Slot } | null>(null);
  const slot: Slot | undefined = picked && picked.id === task?.id ? picked.slot : slots[0];
  const choose = (s: Slot) => { if (task) setPicked({ id: task.id, slot: s }); };
  const [panel, setPanel] = useState(false);
  const [undo, setUndo] = useState<{ id: string; run: () => Promise<void> } | null>(null);
  const [dir, setDir] = useState(1);
  useEffect(() => { if (!undo) return; const id = window.setTimeout(() => setUndo(null), 7000); return () => window.clearTimeout(id); }, [undo]);

  const act = async (kind: 'move' | 'done' | 'inbox' | 'delete') => {
    if (!task || (kind === 'move' && (!slot || isPast(slot)))) return;
    const t = task, s = useAppStore.getState();
    if (kind === 'move' || kind === 'done') vibrateSuccess(); else vibrateMedium();
    if (settings.soundEnabled) playSwipeSound(({ move: 'up', done: 'right', inbox: 'left', delete: 'down' } as const)[kind]);
    setDir(1); setPanel(false);
    setHandled(l => [...l, { id: t.id, color: t.color }]);
    const occ = t.date ?? s.selectedDate;
    setUndo({ id: t.id, run: async () => {
      const st = useAppStore.getState();
      if (kind === 'done') await st.toggleTaskComplete(t.id, occ);
      else await st.restoreTasks([t]);
    } });
    if (kind === 'move') {
      if (t.isAllDay) await s.updateTask(t.id, { isAllDay: false });
      await s.rescheduleTask(t.id, slot!.date, slot!.time);
    }
    else if (kind === 'done') await s.toggleTaskComplete(t.id, occ);
    else if (kind === 'inbox') await s.moveTaskToInbox(t.id);
    else await s.deleteTask(t.id);
  };
  const back = async () => {
    if (!undo) return;
    vibrateLight(); setDir(-1);
    const u = undo;
    setUndo(null);
    await u.run();
    setHandled(l => l.filter(h => h.id !== u.id));
  };

  // Tirer vers le bas ferme, comme le Focus
  const drop = useMotionValue(0);
  const radius = useTransform(drop, [0, 60], [0, 44]), dropS = useTransform(drop, [0, 400], [1, 0.93]);
  const onPanEnd = (_: PointerEvent, i: PanInfo) => {
    if (drop.get() > 150 || (i.velocity.y > 700 && drop.get() > 20)) { vibrateLight(); onClose(); }
    else animate(drop, 0, reduced ? { duration: 0 } : GLIDE);
  };

  // Calendrier ouvert : le moment choisi remonte pour rester visible au-dessus
  const root = useRef<HTMLDivElement>(null), when = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState({ lift: 0, w: 390, small: 1 });
  useLayoutEffect(() => {
    const read = () => {
      if (!root.current || !when.current) return;
      const free = root.current.clientHeight - PANEL_H - 44;
      const end = when.current.offsetTop + when.current.offsetHeight, lift = Math.max(0, end + 12 - free);
      setGeo({ lift, w: root.current.clientWidth, small: Math.min(1, (free - 24) / when.current.offsetHeight) });
    };
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [task?.id]);

  const late = !!slot && isPast(slot);
  const clash = task && slot && !late ? clashAt(tasks, task, slot) : undefined;
  const total = handled.length + pending.length;
  const color = task?.color ?? settings.accentColor;
  const key = task?.id ?? 'fin';
  const label = 'mt-2 block text-center text-[13px] font-medium';

  return (
    <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 31 }} className="fixed inset-0 z-50" role="dialog" aria-label="Replanifier">
      <motion.div ref={root} data-own-swipe className="relative h-full w-full overflow-hidden" style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)', y: drop, scale: dropS, borderRadius: radius }}>
        <motion.div className="absolute inset-0 flex flex-col pt-safe" style={{ touchAction: 'none' }} onPan={(_, i) => { if (!panel) drop.set(Math.max(0, i.offset.y)); }} onPanEnd={onPanEnd}>
          {/* Tâche */}
          <div className="relative flex min-h-[130px] flex-[1.1] items-end justify-center px-7 pb-6 text-center">
            <AnimatePresence initial={false} mode="popLayout" custom={dir}>
              <motion.div key={key} custom={dir} className="flex w-full flex-col items-center gap-2.5"
                variants={{ in: (d: number) => ({ x: 90 * d, opacity: 0, filter: 'blur(10px)', scale: 0.96 }), on: { x: 0, opacity: panel ? 0 : 1, filter: 'blur(0px)', scale: 1 }, out: (d: number) => ({ x: -90 * d, opacity: 0, filter: 'blur(10px)', scale: 0.96 }) }}
                initial="in" animate="on" exit="out" transition={{ ...GLIDE, opacity: SOFT, filter: SOFT }}>
                <span className="flex items-center gap-[7px] text-[15px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {task && <span className="flex" style={{ color: ink(task.color) }}><DynamicIcon name={task.icon} size={16} /></span>}
                  {task ? `${dayName(task.date!)}${task.startTime && !task.isAllDay ? `, ${task.startTime}` : ''}` : 'Plus rien en retard'}
                </span>
                <h1 className="line-clamp-3 max-w-[32rem] text-balance text-[34px] font-bold leading-[1.12] tracking-[-0.6px]">{task ? task.title : 'Tout est à jour'}</h1>
              </motion.div>
            </AnimatePresence>
          </div>

          {task && slot ? (
            <>
              {/* Nouveau moment */}
              <motion.div ref={when} style={{ originY: 1 }} animate={{ y: panel ? -geo.lift : 0, scale: panel ? geo.small : 1 }} transition={reduced ? { duration: 0 } : GLIDE} className="flex-shrink-0 text-center">
                <p className="text-[17px] font-medium" style={{ color: late ? 'var(--warning-ink)' : 'var(--text-secondary)' }} aria-live="polite">{late ? 'Déjà passé' : dayName(slot.date)}</p>
                <button type="button" onClick={() => { vibrateLight(); setPanel(v => !v); }} aria-label={`Choisir un autre moment, ${dayName(slot.date)} ${slot.time}`} aria-expanded={panel}
                  className="flex w-full justify-center overflow-hidden text-[84px] font-semibold leading-[1.12] tracking-[-3px] tabular-nums">
                  {slot.time.split('').map((c, i) => (
                    <span key={i} className="relative inline-flex justify-center">
                      <AnimatePresence initial={false} mode="popLayout">
                        <motion.span key={c} initial={{ y: 34, opacity: 0, filter: 'blur(6px)' }} animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }} exit={{ y: -34, opacity: 0, filter: 'blur(6px)' }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>{c}</motion.span>
                      </AnimatePresence>
                    </span>
                  ))}
                </button>
                <p className="h-5 truncate px-8 text-[13px]" style={{ color: 'var(--text-secondary)' }}>{clash ? `En même temps que ${clash.title}` : ''}</p>
              </motion.div>

              <motion.div animate={{ opacity: panel ? 0 : 1, y: panel ? -40 : 0 }} transition={SOFT} style={{ pointerEvents: panel ? 'none' : 'auto' }} aria-hidden={panel || undefined} inert={panel} className="flex flex-[1.3] flex-col items-center">
                <div className="mt-3 flex justify-center gap-1.5 px-3">
                  {slots.map(s => {
                    const on = same(s, slot);
                    return <motion.button key={`${s.date}${s.time}`} type="button" whileTap={{ scale: 1.06 }} transition={GLASS} aria-pressed={on} onClick={() => { vibrateLight(); choose(s); }}
                      className="h-[46px] whitespace-nowrap rounded-full px-4 text-[15px] font-semibold tabular-nums first-letter:uppercase" style={{ backgroundColor: on ? 'var(--bg-secondary)' : 'transparent', transition: 'background-color .25s' }}>{chipName(s)}</motion.button>;
                  })}
                </div>
                <div className="flex flex-1 items-center justify-center gap-5">
                  <div className="w-[84px]"><div className="flex justify-center"><Glass size={68} label="C'est fait" onClick={() => void act('done')}><Check size={29} strokeWidth={2.4} /></Glass></div><span aria-hidden className={label} style={{ color: 'var(--text-secondary)' }}>C'est fait</span></div>
                  <div className="w-[92px]"><div className="flex justify-center"><Big color={color} label="Déplacer" disabled={late} onClick={() => void act('move')}><ArrowRight size={38} strokeWidth={2.6} /></Big></div><span aria-hidden className={label}>Déplacer</span></div>
                  <div className="w-[84px]"><div className="flex justify-center"><Glass size={68} label="Mettre dans la Boîte" onClick={() => void act('inbox')}><Inbox size={27} /></Glass></div><span aria-hidden className={label} style={{ color: 'var(--text-secondary)' }}>Boîte</span></div>
                </div>
                <div aria-hidden className="flex h-2 justify-center gap-2" style={{ opacity: total > 1 && total <= 14 ? 1 : 0 }}>
                  {Array.from({ length: Math.min(total, 14) }, (_, i) => (
                    <span key={i} className="h-2 rounded-full" style={{ width: i === handled.length ? 24 : 8, backgroundColor: i < handled.length ? handled[i].color : i === handled.length ? 'var(--text-primary)' : 'var(--bg-secondary)', transition: 'width .45s cubic-bezier(.3,1.3,.5,1), background-color .4s' }} />
                  ))}
                </div>
              </motion.div>
            </>
          ) : (
            <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.1 }} className="flex flex-[2.4] items-start justify-center pt-8">
              <svg aria-hidden viewBox="0 0 264 264" className="w-[200px]" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--accent-ink)' }}><circle cx="132" cy="132" r="124" strokeWidth="13" /><path d="M94 135l26 26 53-56" strokeWidth="15" /></svg>
            </motion.div>
          )}
          <div className="flex-shrink-0" style={{ height: 'calc(var(--bar-bottom) + 72px)' }} />
        </motion.div>

        {/* Barre : autre moment, supprimer, fermer ; elle s'étire en calendrier */}
        {panel && <button type="button" aria-label="Fermer le calendrier" className="absolute inset-0 z-10 cursor-default" onClick={() => setPanel(false)} />}
        <div className="pointer-events-none absolute inset-x-0 z-20 flex h-[52px] items-end justify-center" style={{ bottom: 'var(--bar-bottom)' }}>
          <AnimatePresence>
            {undo && !panel && (
              <motion.span key="annuler" className="pointer-events-auto absolute bottom-0 h-[52px] w-[52px]" style={{ left: `calc(50% - ${(task ? 84 : 32) + 64}px)` }} initial={{ x: 64, scale: 0.5, opacity: 0 }} animate={{ x: 0, scale: 1, opacity: 1 }} exit={{ x: 64, scale: 0.5, opacity: 0 }} transition={GLASS}>
                <Glass size={52} label="Annuler" onClick={() => void back()}><Undo2 size={23} strokeWidth={1.9} /></Glass>
              </motion.span>
            )}
          </AnimatePresence>
          <motion.div className={`glass pointer-events-auto flex-shrink-0 overflow-hidden ${panel ? 'glass-card' : ''}`} style={{ position: 'relative', transition: 'background-color .25s' }} initial={false}
            animate={{ width: panel ? Math.min(364, geo.w - 24) : task ? 168 : 64, height: panel ? PANEL_H : 52, borderRadius: panel ? 36 : 26 }} transition={reduced ? { duration: 0 } : { ...GLASS, stiffness: 300 }}>
            <AnimatePresence initial={false}>
              {!panel ? (
                <motion.div key="barre" role="toolbar" aria-label="Replanifier" className="absolute bottom-0 left-1/2 flex h-[52px] items-center" style={{ x: '-50%' }} initial={{ opacity: 0, scale: 1.25, filter: 'blur(8px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 1.25, filter: 'blur(8px)' }} transition={SOFT}>
                  {[
                    ...(task ? [{ l: 'Choisir la date et l\'heure', I: CalendarDays, run: () => { vibrateLight(); setPanel(true); } }, { l: 'Supprimer', I: Trash2, run: () => void act('delete') }] : []),
                    { l: 'Fermer', I: X, run: () => { vibrateLight(); onClose(); } },
                  ].map(({ l, I, run }) => (
                    <motion.button key={l} type="button" whileTap={{ scale: 1.18 }} transition={GLASS} onClick={run} aria-label={l} className="flex h-[52px] w-[52px] items-center justify-center"><I size={23} strokeWidth={1.9} /></motion.button>
                  ))}
                </motion.div>
              ) : slot && (
                <motion.div key="calendrier" className="absolute bottom-0 left-1/2 w-[min(364px,calc(100vw-24px))] p-3" style={{ x: '-50%', originY: 1 }} initial={{ opacity: 0, scale: 0.8, filter: 'blur(10px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.8, filter: 'blur(10px)' }} transition={{ ...GLASS, opacity: SOFT, filter: SOFT }}>
                  <MomentPicker value={slot} onChange={choose} color={color} onInk={onColor(color)} sunday={settings.firstDayOfWeek !== 'monday'} />
                  <motion.button type="button" whileTap={{ scale: 1.03 }} transition={GLASS} disabled={late} onClick={() => void act('move')} className="mt-3 h-[52px] w-full rounded-full text-[17px] font-semibold disabled:opacity-40" style={{ backgroundColor: color, color: onColor(color) }}>Déplacer</motion.button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}
