// Capsule de verre des réponses à un geste. Toujours en bas, sans rien couvrir d'utile :
// - Agenda, Sport, Focus, barre d'onglets : juste au-dessus de la barre ;
// - autres onglets : sur la ligne du bouton +, dans l'espace vide à sa gauche ;
// - iPad : centrée en bas du contenu.
import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, type Transition } from 'framer-motion';
import { PartyPopper, Undo2 } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useQueueStore } from '@/store/useQueueStore';
import { useHaptics } from '@/hooks/useHaptics';
import { useSelection } from '@/lib/selection';
import { useLive } from '@/sport/gym/live';
import { formatDuration } from '@/lib/dateUtils';
import { planAdvance, useOverflow } from '@/lib/overflow';
import { notify, useNotice } from '@/lib/notice';

const DROP: Transition = { type: 'spring', stiffness: 380, damping: 28, mass: 0.8 };

export function Notices() {
  const item = useNotice(s => s.item);
  const clear = useNotice(s => s.clear);
  const tab = useAppStore(s => s.activeTab);
  const tabBar = useAppStore(s => !!s.settings.tabBar);
  const focus = useAppStore(s => !!s.focusTaskId);
  const queue = useQueueStore(s => s.open);
  // Sport : au-dessus de la bulle, de la séance réduite, ou du repos d'une séance ouverte
  const session = useLive(s => (tab !== 'sport' ? null : s.open ? 'open' : s.live ? 'bar' : null));
  // Une feuille ouverte cache la barre : la capsule descend à sa place
  const sheet = useNotice(s => s.sheets > 0);
  const bubble = (tab === 'agenda' || tab === 'sport') && !sheet;
  const selecting = useSelection(s => s.on) && tab === 'agenda';
  const { vibrateLight } = useHaptics();
  useCelebration(focus || queue);

  useEffect(() => {
    if (!item) return;
    const id = window.setTimeout(clear, item.ms);
    return () => window.clearTimeout(id);
  }, [item, clear]);

  // Place : au-dessus d'une barre, ou à côté du bouton +
  const full = focus || queue;
  const beside = !full && !selecting && !tabBar && !bubble && !sheet;
  const lift = selecting ? 134 : full ? 62 : sheet ? 0 : session === 'open' ? 74 : (tabBar ? 64 : 0) + (bubble ? 62 : 0) + (session === 'bar' ? 66 : 0);
  const railLift = selecting ? 134 : sheet && !full ? 0 : session === 'open' ? 74 : full || bubble ? 62 + (session === 'bar' ? 66 : 0) : 0;

  return createPortal(
    <div className={`notice-slot pointer-events-none fixed inset-x-0 z-[130] flex justify-center ${full ? '' : 'rail:left-[88px]'}`}
      style={{ '--lift': `${lift}px`, '--lift-rail': `${railLift}px` } as React.CSSProperties}>
      <div role="status" className={`flex w-full max-w-[28rem] ${beside ? 'justify-start pl-6 pr-[88px] rail:justify-center rail:px-6' : 'justify-center px-6'}`}>
        <AnimatePresence mode="popLayout">
          {item && (
            <motion.div key={item.id} drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.1, bottom: 0.7 }}
              onDragEnd={(_, i) => { if (i.offset.y > 24 || i.velocity.y > 350) clear(); }}
              initial={{ y: 44, scale: 0.55, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 36, scale: 0.6, opacity: 0 }}
              transition={{ ...DROP, opacity: { duration: 0.18 } }}
              className={`glass glass-solid pointer-events-auto flex min-h-[52px] min-w-0 touch-none items-center gap-2.5 rounded-[26px] pl-[18px] ${item.undo ? 'pr-1' : 'pr-[18px]'}`}>
              {item.Icon && <item.Icon size={20} strokeWidth={1.9} className="flex-shrink-0" style={{ color: 'var(--text-primary)' }} aria-hidden />}
              <span className="line-clamp-3 min-w-0 py-2.5 text-[15px] font-medium leading-snug" style={{ color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{item.text}</span>
              {item.action && (
                <button type="button" onClick={() => { vibrateLight(); item.action!.run(); clear(); }} className="-mr-1.5 min-h-[44px] flex-shrink-0 whitespace-nowrap px-1.5 text-[15px] font-semibold" style={{ color: 'var(--accent-ink)' }}>{item.action.label}</button>
              )}
              {item.undo && (
                // Le liseré se vide : c'est le temps qu'il reste pour annuler
                <motion.button type="button" whileTap={{ scale: 1.15 }} onClick={() => { vibrateLight(); void item.undo!(); clear(); }} aria-label="Annuler"
                  className="relative flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full" style={{ color: 'var(--text-primary)' }}>
                  <svg aria-hidden viewBox="0 0 44 44" className="absolute inset-0 h-full w-full -rotate-90">
                    <circle cx="22" cy="22" r="18" fill="none" stroke="var(--accent-ink)" strokeWidth="2.5" strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ animation: `notice-time ${item.ms}ms linear forwards` }} />
                  </svg>
                  <Undo2 size={19} strokeWidth={2.1} aria-hidden />
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>,
    document.body,
  );
}

/** Tâche finie en avance : un mot, et « Avancer la suite » s'il y a des tâches à rapprocher */
function useCelebration(inFocus: boolean) {
  const celebration = useAppStore(s => s.celebration);
  const tasks = useAppStore(s => s.tasks);
  const seen = useRef(0);
  const task = useMemo(() => (celebration?.taskId ? tasks.find(t => t.id === celebration.taskId) : undefined), [celebration, tasks]);
  useEffect(() => {
    if (!celebration || seen.current === celebration.id) return;
    seen.current = celebration.id;
    const d = new Date();
    const canAdvance = !!task?.startTime && !!celebration.date && planAdvance(tasks, celebration.date, task, d.getHours() * 60 + d.getMinutes()).moves.length > 0;
    useAppStore.getState().clearCelebration();
    // Le Focus affiche déjà le temps passé sur son écran de fin
    if (inFocus) return;
    notify(`${formatDuration(celebration.aheadMinutes)} d'avance`, {
      Icon: PartyPopper,
      action: canAdvance ? { label: 'Avancer la suite', run: () => useOverflow.getState().open(task!, celebration.date!, 0, 'advance') } : undefined,
    });
  }, [celebration, task, tasks, inFocus]);
}
