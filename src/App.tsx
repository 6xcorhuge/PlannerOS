// Racine de l'application Routine (clone complet Structured PWA)
import { useEffect, useState, lazy, Suspense } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { AgendaScreen } from '@/components/agenda/AgendaScreen';
import { InboxScreen } from '@/components/inbox/InboxScreen';
// Écrans secondaires chargés à la demande : l'agenda s'affiche plus vite.
// Après une mise à jour, l'app encore ouverte peut réclamer un ancien fichier
// qui n'existe plus : on recharge alors une fois pour prendre la nouvelle version.
function lazyWithReload<T>(load: () => Promise<T>, pick: (m: T) => React.ComponentType<any>) {
  return lazy(async () => {
    try {
      const module = await load();
      sessionStorage.removeItem('planneros.chunkReload');
      return { default: pick(module) };
    } catch (err) {
      if (!sessionStorage.getItem('planneros.chunkReload')) {
        sessionStorage.setItem('planneros.chunkReload', '1');
        window.location.reload();
        return new Promise<never>(() => undefined);
      }
      throw err;
    }
  });
}
const AIScreen = lazyWithReload(() => import('@/components/ai/AIScreen'), m => m.AIScreen);
const SettingsScreen = lazyWithReload(() => import('@/components/settings/SettingsScreen'), m => m.SettingsScreen);
const RescheduleScreen = lazyWithReload(() => import('@/components/reschedule/RescheduleScreen'), m => m.RescheduleScreen);
import { BottomNav } from '@/components/layout/BottomNav';
import { TaskModal } from '@/components/task/TaskModal';
import { FocusTimer } from '@/components/focus/FocusTimer';
import { ReminderCenter } from '@/components/layout/ReminderCenter';
import { SyncManager } from '@/components/layout/SyncManager';
import { CelebrationToast } from '@/components/layout/CelebrationToast';
import { toLocalDateStr } from '@/lib/dateUtils';
import { guessIcon, guessColor } from '@/lib/nlp';
import { importICSFromURL } from '@/lib/icsParser';

export function App() {
  const {
    activeTab, settings, initialize, rescheduleOpen,
    setRescheduleOpen, addTask, importTasksBulk,
  } = useAppStore(
    useShallow(state => ({
      activeTab: state.activeTab,
      settings: state.settings,
      initialize: state.initialize,
      rescheduleOpen: state.rescheduleOpen,
      setRescheduleOpen: state.setRescheduleOpen,
      addTask: state.addTask,
      importTasksBulk: state.importTasksBulk,
    }))
  );

  // Initialisation IndexedDB + pont URL Raccourcis iOS (?add=...&time=...) + sync .ics
  useEffect(() => {
    void initialize().then(async () => {
      const params = new URLSearchParams(window.location.search);
      const addTitle = params.get('add');
      if (addTitle) {
        const time = params.get('time');
        const dateParam = params.get('date');
        await addTask({
          title: addTitle,
          notes: 'Ajouté via Raccourcis iOS',
          date: dateParam ?? (time ? toLocalDateStr() : null),
          startTime: time ?? null,
          durationMinutes: 30,
          isAllDay: false,
          completed: false,
          completedDates: [],
          color: guessColor(addTitle),
          icon: guessIcon(addTitle),
          recurrence: 'none',
          alerts: time ? [0] : [],
          energyLevel: 1,
          subtasks: [],
          source: 'user',
        });
        window.history.replaceState({}, '', window.location.pathname);
      }

      // Lien d'une notification « Fais le point » : ouvrir directement Replanifier
      if (params.get('replanifier')) {
        setRescheduleOpen(true);
        window.history.replaceState({}, '', window.location.pathname);
      }

      // Synchronisation silencieuse des abonnements .ics au démarrage
      const feeds = useAppStore.getState().settings.calendarFeeds ?? [];
      for (const feed of feeds) {
        if (!feed.enabled) continue;
        try {
          const parsed = await importICSFromURL(feed.url, feed.color);
          await importTasksBulk(parsed);
        } catch {
          // Ignorer silencieusement si hors-ligne
        }
      }
    });
  }, [initialize, addTask, importTasksBulk, setRescheduleOpen]);

  // Application dynamique du thème et de la police sur <html>
  useEffect(() => {
    const applyTheme = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const resolved =
        settings.themeMode === 'system'
          ? prefersDark
            ? 'dark'
            : 'light'
          : settings.themeMode;
      document.documentElement.setAttribute('data-theme', resolved);
      // Couleur de la barre d'état iOS assortie au thème (sinon bande noire en mode clair)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#F2F2F7' : '#000000');
      document.documentElement.setAttribute('data-font', settings.fontFamily);
      document.documentElement.style.setProperty('--accent-color', settings.accentColor);
    };

    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [settings.themeMode, settings.fontFamily, settings.accentColor]);

  // App installée sur iOS (barre d'état translucide) : la hauteur annoncée par
  // Safari oublie la zone de la barre d'état, d'où une bande noire en bas de la
  // même hauteur. On rajoute cette zone, sans jamais dépasser la taille de l'écran.
  const [appHeight, setAppHeight] = useState<number | null>(null);
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const measure = () => {
      const insetTop = probe.getBoundingClientRect().height;
      const screenH = Math.max(window.screen.height, window.screen.width) === window.screen.height
        ? window.screen.height : window.screen.width; // portrait
      const target = Math.min(screenH, window.innerHeight + insetTop);
      setAppHeight(target > window.innerHeight ? target : null);
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
      probe.remove();
    };
  }, []);

  // iOS 26.1+ : l'app installée ne descend plus toujours jusqu'en bas de l'écran.
  // Si la bande du bas appartient à la page, on la peint de la couleur du fond de
  // l'écran affiché (carte grise de l'agenda), pour qu'elle se fonde dans l'app.
  useEffect(() => {
    const bottom = activeTab === 'agenda' ? 'var(--bg-card)' : 'var(--bg-app)';
    document.documentElement.style.background = `linear-gradient(to bottom, var(--bg-app) 50%, ${bottom} 50%)`;
    document.body.style.background = 'transparent';
  }, [activeTab]);

  return (
    <div
      className="fixed top-0 left-0 right-0 w-full mx-auto max-w-md overflow-hidden flex flex-col"
      style={{ backgroundColor: 'var(--bg-app)', height: appHeight ?? '100%' }}
    >
      <main className="flex-1 h-full overflow-hidden">
        {activeTab === 'inbox' && <InboxScreen />}
        {activeTab === 'agenda' && <AgendaScreen />}
        <Suspense fallback={null}>
          {activeTab === 'ai' && <AIScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
        </Suspense>
      </main>

      {/* Barre de navigation flottante + FAB */}
      <BottomNav />

      {/* Modale de création / édition */}
      <TaskModal />

      {/* Replanification par swipe cards */}
      <AnimatePresence>
        {rescheduleOpen && (
          <Suspense fallback={null}>
            <RescheduleScreen onClose={() => setRescheduleOpen(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      {/* Rappels des tâches (bandeau, son, notification) */}
      <ReminderCenter />

      {/* Synchro des tâches entre appareils */}
      <SyncManager />

      {/* Bravo quand une tâche est finie en avance */}
      <CelebrationToast />

      {/* Minuteur Focus plein écran */}
      <AnimatePresence>
        <FocusTimer />
      </AnimatePresence>
    </div>
  );
}

export default App;
