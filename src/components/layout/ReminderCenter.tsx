// Rappels dans l'app : vérifie régulièrement les alertes des tâches et prévient
// l'utilisateur (bandeau + son + vibration, ou notification système si l'app
// est en arrière-plan). Les notifications app fermée passent par le push serveur.
import { useEffect, useRef, useState, useCallback, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Bell, Check, Moon, Play, Sun, TrainFront, type LucideIcon } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { computeReminders, reminderKey, type Reminder } from '@/lib/reminders';
import { playNotificationSound } from '@/lib/audio';
import { holdReminders, syncPushReminders } from '@/lib/push';
import { ink, onColor } from '@/lib/contrast';
import { DynamicIcon } from '@/components/common/DynamicIcon';

const FIRED_KEY = 'planneros.firedReminders';
const CHECK_INTERVAL_MS = 15_000;
// Un rappel manqué de moins de 5 min (app rouverte juste après) est encore affiché
const LATE_TOLERANCE_MS = 5 * 60_000;
const TOAST_DURATION_MS = 15_000;
// App ouverte : on réserve au serveur les rappels qui arrivent dans ce délai (le cron passe chaque minute)
const HOLD_AHEAD_MS = 75_000;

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
  const { tasks, settings, startFocus, toggleTaskComplete, setRescheduleOpen } = useAppStore(
    useShallow(state => ({
      tasks: state.tasks,
      settings: state.settings,
      startFocus: state.startFocus,
      toggleTaskComplete: state.toggleTaskComplete,
      setRescheduleOpen: state.setRescheduleOpen,
    }))
  );
  const {
    overdueRemindersEnabled, morningPlanEnabled, morningPlanTime, rescheduleReminderTime, trainConfirmReminderEnabled,
  } = settings;
  const [toasts, setToasts] = useState<Reminder[]>([]);

  // Un seul émetteur par rappel. Notifications activées : le serveur envoie, sauf si l'app est à l'écran, qui l'affiche
  // alors elle-même après l'avoir réservé. Sans notifications : l'app se débrouille seule.
  const pushOn = settings.pushEnabled && 'Notification' in window && Notification.permission === 'granted';
  const subscribed = useRef(true);              // faux : réglage activé, mais ce téléphone n'est plus abonné
  const held = useRef(new Set<string>());       // réservés auprès du serveur

  // Push : renvoie les rappels au serveur après chaque modification des tâches
  // (avec un délai pour regrouper les modifications) et au retour sur l'app.
  useEffect(() => {
    if (!settings.pushEnabled) return;
    const options = { overdueRemindersEnabled, morningPlanEnabled, morningPlanTime, rescheduleReminderTime, trainConfirmReminderEnabled };
    const sync = () => void syncPushReminders(tasks, options)
      // La liste vient d'être remplacée sur le serveur : ce qui était réservé est à réserver de nouveau
      .then(n => { subscribed.current = n !== null; held.current.clear(); }).catch(() => undefined);
    const timer = window.setTimeout(sync, 2000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [tasks, settings.pushEnabled, overdueRemindersEnabled, morningPlanEnabled, morningPlanTime, rescheduleReminderTime, trainConfirmReminderEnabled]);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  useEffect(() => {
    const check = () => {
      const now = Date.now();
      const visible = document.visibilityState === 'visible';
      const byServer = pushOn && subscribed.current;
      if (byServer && !visible) return; // app en arrière-plan : c'est le serveur qui envoie
      const near = computeReminders(tasks, now - LATE_TOLERANCE_MS, now + (byServer ? HOLD_AHEAD_MS : 0), {
        overdueRemindersEnabled, morningPlanEnabled, morningPlanTime, rescheduleReminderTime, trainConfirmReminderEnabled,
      });
      if (near.length === 0) return;
      const fired = loadFired();

      if (byServer) {
        const soon = near.filter(r => r.fireAt > now && !held.current.has(reminderKey(r)) && !(reminderKey(r) in fired));
        if (soon.length) {
          for (const r of soon) held.current.add(reminderKey(r));
          // Réservation perdue (réseau) : le serveur enverra, l'app n'affiche rien
          void holdReminders({ hold: soon }).catch(() => { for (const r of soon) held.current.delete(reminderKey(r)); });
        }
      }

      const due = near.filter(r => r.fireAt <= now && !(reminderKey(r) in fired));
      if (due.length === 0) return;
      for (const r of due) fired[reminderKey(r)] = r.fireAt;
      saveFired(fired);
      // Pas réservé (arrivé avant l'ouverture, ou réseau coupé) : le téléphone l'annonce, l'app se tait
      const fresh = byServer ? due.filter(r => held.current.has(reminderKey(r))) : due;
      if (fresh.length === 0) return;
      if (byServer) void holdReminders({ seen: fresh }).catch(() => undefined);

      if (visible) {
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
  }, [
    tasks, pushOn, settings.soundEnabled, settings.soundPreset, settings.hapticsEnabled, dismiss,
    overdueRemindersEnabled, morningPlanEnabled, morningPlanTime, rescheduleReminderTime, trainConfirmReminderEnabled,
  ]);

  // En haut, sous l'îlot : la place des messages que l'app envoie d'elle-même (comme une notification iOS).
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-safe z-[125] flex rail:left-[88px] flex-col items-center gap-2 px-3 pt-1.5">
      <AnimatePresence mode="popLayout">
        {toasts.map(r => {
          const task = r.taskId ? tasks.find(t => t.id === r.taskId!.split('__')[0]) : undefined;
          const close = () => dismiss(r.id);
          const label = r.kind === 'late' ? 'Tu as terminé ?' : r.kind === 'task' ? r.body : r.kind === 'train' ? 'Confirme ton TGV Max' : r.kind === 'morning' ? 'Plan du matin' : 'Point du soir';
          const detail = r.kind === 'morning' || r.kind === 'evening' || r.kind === 'train' ? r.body.replace(`${r.subject} · `, '') : null;
          // Un seul geste mis en avant, le seul en couleur ; « en retard » en propose deux, écrits en toutes lettres
          const main = r.kind === 'task' && r.taskId ? { name: 'Lancer le Focus', Icon: Play, run: () => startFocus(r.taskId!, r.date) }
            : r.kind === 'evening' ? { name: 'Replanifier', Icon: ArrowRight, run: () => setRescheduleOpen(true) }
            : r.kind === 'train' ? { name: 'Ouvrir SNCF Connect', Icon: ArrowUpRight, run: () => { window.open('https://www.sncf-connect.com/', '_blank', 'noopener'); } }
            : null;
          return (
            <ReminderCard key={r.id} onClose={close} color={task?.color ?? settings.accentColor} icon={task ? <DynamicIcon name={task.icon} size={21} /> : r.kind === 'morning' ? <Sun size={21} /> : r.kind === 'train' ? <TrainFront size={21} /> : r.kind === 'evening' ? <Moon size={21} /> : <Bell size={21} />}
              label={label} title={r.subject ?? r.title} detail={detail}
              main={main && { ...main, run: () => { main.run(); close(); } }}
              late={r.kind === 'late' && r.taskId ? {
                done: () => { void toggleTaskComplete(r.taskId!, r.date); close(); },
                plan: () => { setRescheduleOpen(true); close(); },
              } : null} />
          );
        })}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

const DROP = { type: 'spring', stiffness: 330, damping: 28, mass: 0.9 } as const;

/** Carte de verre ; on la chasse en la poussant vers le haut */
function ReminderCard({ ref, color, icon, label, title, detail, main, late, onClose }: {
  ref?: Ref<HTMLDivElement>; color: string; icon: ReactNode; label: string; title: string; detail: string | null;
  main: { name: string; Icon: LucideIcon; run: () => void } | null; late: { done: () => void; plan: () => void } | null; onClose: () => void;
}) {
  const tint = { backgroundColor: `color-mix(in srgb, ${color} 90%, transparent)`, color: onColor(color) };
  return (
    <motion.div ref={ref} layout drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.8, bottom: 0.08 }}
      onDragEnd={(_, i) => { if (i.offset.y < -24 || i.velocity.y < -350) onClose(); }}
      initial={{ y: -70, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -70, scale: 0.6, opacity: 0 }} transition={{ ...DROP, opacity: { duration: 0.2 } }}
      role="alert" className="glass glass-solid pointer-events-auto w-full max-w-[28rem] touch-none p-3" style={{ borderRadius: 30, color: 'var(--text-primary)' }}>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 20%, transparent)`, color: ink(color) }} aria-hidden>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] leading-tight opacity-75">{label}</span>
          <span className="line-clamp-2 text-[17px] font-semibold leading-snug">{title}</span>
          {detail && <span className="line-clamp-2 text-[13px] leading-snug opacity-75">{detail}</span>}
        </span>
        {main && (
          <motion.button type="button" whileTap={{ scale: 1.12 }} transition={DROP} onClick={main.run} aria-label={main.name} className="h-12 w-12 flex-shrink-0">
            <span className="glass flex h-full w-full items-center justify-center rounded-full" style={tint}><main.Icon size={21} strokeWidth={2.4} fill={main.Icon === Play ? 'currentColor' : 'none'} className={main.Icon === Play ? 'ml-0.5' : ''} /></span>
          </motion.button>
        )}
      </div>
      {late && (
        <div className="mt-3 flex gap-2">
          <motion.button type="button" whileTap={{ scale: 1.04 }} transition={DROP} onClick={late.plan} className="h-11 flex-1 rounded-full text-[15px] font-semibold" style={{ backgroundColor: 'var(--glass-on)' }}>Replanifier</motion.button>
          <motion.button type="button" whileTap={{ scale: 1.04 }} transition={DROP} onClick={late.done} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold" style={tint}><Check size={17} strokeWidth={2.8} />C'est fait</motion.button>
        </div>
      )}
      <button type="button" onClick={onClose} className="sr-only">Fermer le rappel</button>
    </motion.div>
  );
}
