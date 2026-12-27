// « Terminé ? » : la seule question de l'app sur une tâche finie et pas cochée (avant : quatre endroits différents).
// - posée une fois par tâche, dans l'heure qui suit sa fin, quand l'app est à l'écran (sinon c'est la notification) ;
// - elle attend que tu aies fini : rien pendant une saisie, une fenêtre ouverte, le Focus ou une sélection ;
// - sans réponse, elle se range dans la pastille des retards, en haut de l'agenda.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Clock } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { ink, onColor } from '@/lib/contrast';
import { getTasksForDate, minutesToTime, timeToMinutes, toLocalDateStr } from '@/lib/dateUtils';
import { notify } from '@/lib/notice';
import { planOverflow, useOverflow } from '@/lib/overflow';
import { holdReminders } from '@/lib/push';
import { LATE_DELAY_MINUTES } from '@/lib/reminders';
import { useSelection } from '@/lib/selection';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import type { TaskItem } from '@/types';

const ASKED_KEY = 'planneros:late:asked';
const WINDOW_MIN = 60;       // au-delà d'une heure, la pastille suffit
const SHOWN_MS = 20_000;
const DROP = { type: 'spring', stiffness: 330, damping: 28, mass: 0.9 } as const;

const readAsked = (): string[] => { try { return JSON.parse(localStorage.getItem(ASKED_KEY) ?? '[]') as string[]; } catch { return []; } };
const endOf = (t: TaskItem) => timeToMinutes(t.startTime!) + t.durationMinutes;
/** L'heure de fin en fait partie : une tâche rallongée est redemandée à sa nouvelle fin */
const askKey = (t: TaskItem, date: string) => `${t.id.split('__')[0]}|${date}|${endOf(t)}`;

/** Quelque chose est ouvert ou en cours de frappe : la question attend */
function busy(): boolean {
  const s = useAppStore.getState(), el = document.activeElement;
  return s.taskModalOpen || s.rescheduleOpen || !!s.focusTaskId || useSelection.getState().on
    || (el instanceof HTMLElement && el.matches('input, textarea, [contenteditable]')) || !!document.querySelector('[role="dialog"], [role="alert"]'); // alert : un rappel occupe déjà la place
}

export function LateCard() {
  const { tasks, enabled, covered, toggleTaskComplete, setRescheduleOpen } = useAppStore(useShallow(s => ({
    tasks: s.tasks, enabled: s.settings.overdueRemindersEnabled, covered: s.taskModalOpen || s.rescheduleOpen || !!s.focusTaskId, toggleTaskComplete: s.toggleTaskComplete, setRescheduleOpen: s.setRescheduleOpen,
  })));
  const { vibrateLight, vibrateSuccess } = useHaptics();
  const [now, setNow] = useState(() => new Date());
  const [asked, setAsked] = useState(readAsked);
  const [free, setFree] = useState(false);
  const date = toLocalDateStr(now), minute = now.getHours() * 60 + now.getMinutes();

  useEffect(() => {
    const tick = () => { setNow(new Date()); setFree(document.visibilityState === 'visible' && !busy()); };
    tick();
    const id = window.setInterval(tick, 1500);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);

  const task = useMemo(() => {
    if (!enabled) return null;
    return getTasksForDate(tasks, date)
      .filter(t => t.startTime && !t.isAllDay && !t.completed && !t.anchor && !t.sharedCal && t.source !== 'calendar_ics'
        && endOf(t) <= minute && minute - endOf(t) <= WINDOW_MIN && !asked.includes(askKey(t, date)))
      .sort((a, b) => endOf(b) - endOf(a))[0] ?? null;
  }, [tasks, enabled, date, minute, asked]);
  const show = free && !covered ? task : null;
  const showKey = show ? askKey(show, date) : null;

  const settle = (t: TaskItem) => {
    const next = [...readAsked().slice(-60), askKey(t, date)];
    try { localStorage.setItem(ASKED_KEY, JSON.stringify(next)); } catch { /* navigation privée */ }
    setAsked(next);
  };
  useEffect(() => {
    if (!show) return;
    // Posée ici : la notification « Terminé ? » prévue 10 min après la fin ne part plus
    const [y, m, d] = date.split('-').map(Number);
    const fireAt = new Date(y, m - 1, d).getTime() + (endOf(show) + LATE_DELAY_MINUTES) * 60_000;
    void holdReminders({ seen: [{ id: `${show.id.split('__')[0]}|${date}|late`, fireAt }] }).catch(() => undefined);
    const id = window.setTimeout(() => settle(show), SHOWN_MS);
    return () => window.clearTimeout(id);
  }, [showKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = async (t: TaskItem) => {
    vibrateSuccess(); settle(t);
    const id = t.id.split('__')[0];
    await toggleTaskComplete(id, date);
    notify("C'est fait", { Icon: Check, undo: () => useAppStore.getState().toggleTaskComplete(id, date) });
  };
  const more = async (t: TaskItem) => {
    vibrateLight(); settle(t);
    const s = useAppStore.getState();
    const live = s.tasks.find(x => x.id === t.id.split('__')[0]);
    if (!live) return;
    // 15 min à partir de maintenant, pas de la fin prévue (déjà passée)
    const extra = Math.max(15, Math.ceil((minute + 15 - endOf(t)) / 5) * 5);
    const plan = planOverflow(s.tasks, date, { ...live, startTime: t.startTime, durationMinutes: t.durationMinutes }, extra);
    // La suite est touchée : on montre ce qui se décale avant d'appliquer
    if (plan.moves.length || plan.clashes.length || plan.noRoom.length || live.recurrence !== 'none') {
      s.setSelectedDate(date); s.setActiveTab('agenda');
      useOverflow.getState().open(live, date, extra);
      return;
    }
    await s.updateTask(live.id, { durationMinutes: live.durationMinutes + extra });
    notify(`Prolongée jusqu'à ${minutesToTime(plan.newEnd % 1440)}`, { Icon: Clock, undo: () => useAppStore.getState().restoreTasks([live]) });
  };

  const btn = 'flex h-[46px] items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold';
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-safe z-[44] flex justify-center px-3 pt-1.5 rail:left-[88px]">
      <AnimatePresence mode="popLayout">
        {show && (
          <motion.div key={showKey} drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.8, bottom: 0.08 }}
            onDragEnd={(_, i) => { if (i.offset.y < -24 || i.velocity.y < -350) settle(show); }}
            initial={{ y: -70, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1, transition: { ...DROP, opacity: { duration: 0.2 } } }}
            // Se range dans la pastille des retards, en haut à droite
            exit={{ x: '18%', y: -48, scale: 0.12, opacity: 0, transition: { duration: 0.34, ease: [0.4, 0, 0.2, 1], opacity: { duration: 0.2, delay: 0.14 } } }}
            role="alertdialog" aria-label={`${show.title} : terminé ?`} className="glass glass-card pointer-events-auto w-full max-w-[28rem] touch-none p-3" style={{ borderRadius: 30, color: 'var(--text-primary)' }}>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${show.color} 20%, transparent)`, color: ink(show.color) }} aria-hidden><DynamicIcon name={show.icon} size={21} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-tight" style={{ color: 'var(--text-secondary)' }}>Terminé&nbsp;? Prévu jusqu'à {minutesToTime(endOf(show) % 1440)}</span>
                <span className="line-clamp-2 text-[17px] font-semibold leading-snug">{show.title}</span>
              </span>
            </div>
            <div className="mt-3 flex gap-2">
              <motion.button type="button" whileTap={{ scale: 1.05 }} transition={DROP} onClick={() => void more(show)} className={`${btn} flex-shrink-0 px-4`} style={{ backgroundColor: 'var(--glass-on)' }}>+15 min</motion.button>
              <motion.button type="button" whileTap={{ scale: 1.05 }} transition={DROP} onClick={() => { vibrateLight(); settle(show); setRescheduleOpen(true); }} className={`${btn} flex-1`} style={{ backgroundColor: 'var(--glass-on)' }}>Replanifier</motion.button>
              <motion.button type="button" whileTap={{ scale: 1.05 }} transition={DROP} onClick={() => void done(show)} className={`${btn} flex-1`} style={{ backgroundColor: show.color, color: onColor(show.color) }}><Check size={17} strokeWidth={2.8} />C'est fait</motion.button>
            </div>
            <button type="button" onClick={() => settle(show)} className="sr-only">Plus tard</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
