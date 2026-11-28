// Rappels dans l'app : vérifie régulièrement les alertes des tâches et prévient
// l'utilisateur (bandeau + son + vibration, ou notification système si l'app
// est en arrière-plan). Les notifications app fermée passent par le push serveur.
import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Play, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { computeReminders, type Reminder } from '@/lib/reminders';
import { playNotificationSound } from '@/lib/audio';
import { syncPushReminders } from '@/lib/push';

const FIRED_KEY = 'planneros.firedReminders';
const CHECK_INTERVAL_MS = 15_000;
// Un rappel manqué de moins de 5 min (app rouverte juste après) est encore affiché
const LATE_TOLERANCE_MS = 5 * 60_000;
const TOAST_DURATION_MS = 15_000;

function loadFired(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

function saveFired(fired: Record<string, number>): void {
  try {
    const cutoff = Date.now() - 2 * 86_400_000;
    const pruned = Object.fromEntries(Object.entries(fired).filter(([, t]) => t > cutoff));
    localStorage.setItem(FIRED_KEY, JSON.stringify(pruned));
  } catch {
    // Stockage indisponible (navigation privée) : on ignore
  }
}

async function showSystemNotification(reminder: Reminder): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const options: NotificationOptions = {
    body: reminder.body,
    tag: reminder.id,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: '/' },
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(reminder.title, options);
      return;
    }
    new Notification(reminder.title, options);
  } catch {
    // Certains navigateurs refusent new Notification() hors service worker
  }
}

export function ReminderCenter() {
  const { tasks, settings, startFocus } = useAppStore(
    useShallow(state => ({
      tasks: state.tasks,
      settings: state.settings,
      startFocus: state.startFocus,
    }))
  );
  const [toasts, setToasts] = useState<Reminder[]>([]);

  // Push : renvoie les rappels au serveur après chaque modification des tâches
  // (avec un délai pour regrouper les modifications) et au retour sur l'app.
  useEffect(() => {
    if (!settings.pushEnabled) return;
    const sync = () => void syncPushReminders(tasks).catch(() => undefined);
    const timer = window.setTimeout(sync, 2000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [tasks, settings.pushEnabled]);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  useEffect(() => {
    const check = () => {
      const now = Date.now();
      const due = computeReminders(tasks, now - LATE_TOLERANCE_MS, now);
      if (due.length === 0) return;

      const fired = loadFired();
      const fresh = due.filter(r => !(r.id in fired));
      if (fresh.length === 0) return;

      for (const r of fresh) fired[r.id] = r.fireAt;
      saveFired(fired);

      if (document.visibilityState === 'visible') {
        setToasts(prev => [...prev.filter(t => !fresh.some(f => f.id === t.id)), ...fresh]);
        if (settings.soundEnabled) playNotificationSound(settings.soundPreset);
        if (settings.hapticsEnabled && 'vibrate' in navigator) navigator.vibrate([80, 60, 80]);
        for (const r of fresh) {
          window.setTimeout(() => dismiss(r.id), TOAST_DURATION_MS);
        }
      } else {
        for (const r of fresh) void showSystemNotification(r);
      }
    };

    check();
    const interval = window.setInterval(check, CHECK_INTERVAL_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
    };
  }, [tasks, settings.soundEnabled, settings.soundPreset, settings.hapticsEnabled, dismiss]);

  return (
    <div className="fixed top-safe left-0 right-0 z-[60] pointer-events-none flex flex-col items-center gap-2 px-4 pt-2">
      <AnimatePresence>
        {toasts.map(r => (
          <motion.div
            key={r.id}
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -24 }}
            role="alert"
            className="pointer-events-auto w-full max-w-md flex items-center gap-3 rounded-2xl px-4 py-3 shadow-2xl"
            style={{ backgroundColor: settings.accentColor }}
          >
            <Bell size={20} color="#FFFFFF" className="flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white truncate">{r.title}</p>
              <p className="text-xs text-white/85 truncate">{r.body}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                startFocus(r.taskId);
                dismiss(r.id);
              }}
              className="flex h-9 items-center gap-1 rounded-full bg-white/20 px-3 text-xs font-semibold text-white"
              aria-label="Lancer le mode Focus"
            >
              <Play size={12} /> Focus
            </button>
            <button
              type="button"
              onClick={() => dismiss(r.id)}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/15"
              aria-label="Fermer le rappel"
            >
              <X size={16} color="#FFFFFF" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
