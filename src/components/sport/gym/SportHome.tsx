// Onglet Sport : trois pages (Calendrier, Entraînement, Carnet) choisies par la bulle du bas, et ce qui s'ouvre par-dessus.
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { BookText, CalendarDays, Dumbbell, type LucideIcon } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { useHaptics } from '@/hooks/useHaptics';
import { startSession } from '@/sport/gym/actions';
import { useSportUI, type SportPage } from '@/sport/gym/ui';
import { ActivitySheet } from '../ActivitySheet';
import { SessionSheet } from '../SessionSheet';
import { SportScreen } from '../SportScreen';
import { FlameButton } from '../FlameButton';
import { BookScreen } from './BookScreen';
import { ExoSheet } from './ExoSheet';
import { LiveBar, SessionScreen } from './SessionScreen';
import { TrainScreen } from './TrainScreen';

const PAGES: [SportPage, string, LucideIcon][] = [['calendar', 'Calendrier', CalendarDays], ['train', 'Entraînement', Dumbbell], ['book', 'Carnet d’entraînement', BookText]];

export function SportHome() {
  const page = useSportUI(s => s.page), start = useSportUI(s => s.start), view = useSportUI(s => s.view);
  const raised = useAppStore(s => !!s.settings.tabBar);
  const workout = useSportStore(s => (view ? s.workouts.find(w => w.id === view) ?? null : null));
  const focus = useSportStore(s => s.focusDate);
  const { vibrateLight } = useHaptics();
  // Séance demandée (bouton +, Agenda)
  useEffect(() => { if (start) { useSportUI.getState().done(); startSession(start.rt, start.type); } }, [start]);
  // Séance à montrer (Agenda, Entraînement) : c'est le Calendrier qui l'ouvre
  useEffect(() => { if (focus) useSportUI.getState().go('calendar'); }, [focus]);
  return (
    <>
      {page === 'calendar' ? <SportScreen /> : page === 'train' ? <TrainScreen /> : <BookScreen />}
      <LiveBar raised={raised} />
      <nav aria-label="Pages du sport" className={`pointer-events-none fixed inset-x-0 z-40 flex justify-center rail:left-[88px] ${raised ? 'mb-[64px] rail:mb-0' : ''}`} style={{ bottom: 'var(--bar-bottom)' }}>
        <div className="relative flex h-[52px] w-full max-w-[28rem] items-center justify-center px-6">
        <FlameButton onOpen={() => { vibrateLight(); useSportUI.getState().setFlame(true); }} />
        <div className="glass pointer-events-auto flex h-[52px] items-center rounded-full px-1">
          {PAGES.map(([id, label, Icon]) => (
            <motion.button key={id} type="button" whileTap={{ scale: 1.1 }} aria-label={label} aria-current={page === id ? 'page' : undefined}
              onClick={() => { vibrateLight(); useSportUI.getState().go(id); }} className="flex h-11 w-14 items-center justify-center rounded-full"
              style={{ color: 'var(--text-primary)', backgroundColor: page === id ? 'var(--glass-on)' : 'transparent' }}>
              <Icon size={23} strokeWidth={1.9} />
            </motion.button>
          ))}
        </div>
        </div>
      </nav>
      <ActivitySheet />
      <ExoSheet />
      <SessionSheet workout={workout} z={60} onClose={() => useSportUI.getState().openView(null)} />
      <SessionScreen />
    </>
  );
}
