// Interface Replanifier – swipe cards + boutons rapides pour les tâches passées non terminées
import { useState, useMemo } from 'react';
import { motion, useMotionValue, useTransform, AnimatePresence } from 'framer-motion';
import { Check, Inbox, ArrowUp, Trash2, Sparkles, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { playSwipeSound } from '@/lib/audio';
import { computeFreeSlots, getTasksForDate, toLocalDateStr } from '@/lib/dateUtils';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import type { TaskItem } from '@/types';

interface SwipeCardProps {
  task: TaskItem;
  onSwipeRight: () => void;
  onSwipeLeft: () => void;
  onSwipeUp: () => void;
  onSwipeDown: () => void;
}

function SwipeCard({ task, onSwipeRight, onSwipeLeft, onSwipeUp, onSwipeDown }: SwipeCardProps) {
  const settings = useAppStore(state => state.settings);
  const { vibrateSuccess, vibrateError, vibrateMedium } = useHaptics();

  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotate = useTransform(x, [-150, 150], [-14, 14]);
  const rightOpacity = useTransform(x, [30, 100], [0, 1]);
  const leftOpacity = useTransform(x, [-100, -30], [1, 0]);
  const upOpacity = useTransform(y, [-100, -30], [1, 0]);
  const downOpacity = useTransform(y, [30, 100], [0, 1]);

  const handleDragEnd = (_: unknown, info: { offset: { x: number; y: number } }) => {
    const { x: ox, y: oy } = info.offset;
    const threshold = 75;

    if (Math.abs(oy) > Math.abs(ox)) {
      if (oy < -threshold) {
        vibrateSuccess();
        if (settings.soundEnabled) playSwipeSound('up');
        onSwipeUp();
      } else if (oy > threshold) {
        vibrateError();
        if (settings.soundEnabled) playSwipeSound('down');
        onSwipeDown();
      }
    } else {
      if (ox > threshold) {
        vibrateSuccess();
        if (settings.soundEnabled) playSwipeSound('right');
        onSwipeRight();
      } else if (ox < -threshold) {
        vibrateMedium();
        if (settings.soundEnabled) playSwipeSound('left');
        onSwipeLeft();
      }
    }
  };

  return (
    <motion.div
      style={{ x, y, rotate }}
      drag
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.8}
      onDragEnd={handleDragEnd}
      whileTap={{ scale: 1.02 }}
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
    >
      <motion.div
        style={{ opacity: rightOpacity }}
        className="absolute top-6 left-6 flex items-center gap-2 rounded-2xl bg-green-500/20 px-4 py-2 border-2 border-green-500 z-10 pointer-events-none"
      >
        <Check size={18} className="text-green-500" />
        <span className="font-bold text-green-500 text-sm">Terminée</span>
      </motion.div>

      <motion.div
        style={{ opacity: leftOpacity }}
        className="absolute top-6 right-6 flex items-center gap-2 rounded-2xl bg-gray-500/20 px-4 py-2 border-2 border-gray-400 z-10 pointer-events-none"
      >
        <Inbox size={18} className="text-gray-400" />
        <span className="font-bold text-gray-400 text-sm">Boîte</span>
      </motion.div>

      <motion.div
        style={{ opacity: upOpacity }}
        className="absolute top-6 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-2xl bg-blue-500/20 px-4 py-2 border-2 border-blue-500 z-10 pointer-events-none"
      >
        <ArrowUp size={18} className="text-blue-500" />
        <span className="font-bold text-blue-500 text-sm">Replanifier</span>
      </motion.div>

      <motion.div
        style={{ opacity: downOpacity }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-2xl bg-red-500/20 px-4 py-2 border-2 border-red-500 z-10 pointer-events-none"
      >
        <Trash2 size={18} className="text-red-500" />
        <span className="font-bold text-red-500 text-sm">Supprimer</span>
      </motion.div>

      <div
        className="rounded-3xl p-6 h-64 flex flex-col justify-between shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-card)',
          border: `2px solid ${task.color}40`,
        }}
      >
        <div className="flex items-start gap-4">
          <div
            className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${task.color}25` }}
          >
            <DynamicIcon name={task.icon} size={28} color={task.color} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {task.title}
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              {task.date} · {task.startTime ?? 'Sans heure'}
            </p>
          </div>
        </div>

        {task.notes && (
          <p className="text-sm line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
            {task.notes}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 mt-auto text-xs font-medium">
          <span className="text-green-500">→ Terminée</span>
          <span className="text-gray-400 text-right">← Boîte</span>
          <span className="text-blue-500">↑ Replanifier</span>
          <span className="text-red-500 text-right">↓ Supprimer</span>
        </div>
      </div>
    </motion.div>
  );
}

export function RescheduleScreen({ onClose }: { onClose: () => void }) {
  const {
    tasks, settings, toggleTaskComplete, moveTaskToInbox,
    deleteTask, rescheduleTask, selectedDate,
  } = useAppStore(
    useShallow(state => ({
      tasks: state.tasks,
      settings: state.settings,
      toggleTaskComplete: state.toggleTaskComplete,
      moveTaskToInbox: state.moveTaskToInbox,
      deleteTask: state.deleteTask,
      rescheduleTask: state.rescheduleTask,
      selectedDate: state.selectedDate,
    }))
  );

  const { vibrateMedium } = useHaptics();

  const overdueTasks = useMemo(() => {
    const today = toLocalDateStr();
    return tasks.filter(task => {
      if (task.completed || !task.date) return false;
      if (!settings.includeRecurringInReschedule && task.recurrence !== 'none') return false;
      if (!settings.includeAllDayInReschedule && task.isAllDay) return false;
      return task.date < today;
    });
  }, [tasks, settings.includeRecurringInReschedule, settings.includeAllDayInReschedule]);

  const [currentIndex, setCurrentIndex] = useState(0);

  const handleSwipeRight = async (task: TaskItem) => {
    await toggleTaskComplete(task.id, task.date ?? selectedDate);
    setCurrentIndex(i => i + 1);
  };

  const handleSwipeLeft = async (task: TaskItem) => {
    await moveTaskToInbox(task.id);
    setCurrentIndex(i => i + 1);
  };

  const handleSwipeUp = async (task: TaskItem) => {
    const today = toLocalDateStr();
    const todayTasks = getTasksForDate(tasks, today).filter(t => t.startTime !== null);
    const freeSlots = computeFreeSlots(todayTasks, 8 * 60, 23 * 60);
    const nextSlot = freeSlots.find(s => s.durationMinutes >= task.durationMinutes);
    await rescheduleTask(task.id, today, nextSlot?.startTime ?? '09:00');
    setCurrentIndex(i => i + 1);
  };

  const handleSwipeDown = async (task: TaskItem) => {
    await deleteTask(task.id);
    setCurrentIndex(i => i + 1);
  };

  const handleAutoReschedule = async () => {
    vibrateMedium();
    const today = toLocalDateStr();
    let simulatedTasks = getTasksForDate(tasks, today).filter(t => t.startTime !== null);

    for (const task of overdueTasks.slice(currentIndex)) {
      const slots = computeFreeSlots(simulatedTasks, 8 * 60, 23 * 60);
      const slot = slots.find(s => s.durationMinutes >= task.durationMinutes);
      const startTime = slot?.startTime ?? '09:00';
      await rescheduleTask(task.id, today, startTime);
      simulatedTasks = [...simulatedTasks, { ...task, date: today, startTime }];
    }
    onClose();
  };

  const currentTask = overdueTasks[currentIndex];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="fixed inset-0 z-50 flex flex-col mx-auto max-w-md"
      style={{ backgroundColor: 'var(--bg-app)' }}
    >
      {/* En-tête */}
      <div className="flex-shrink-0 px-4 pt-safe pt-4 pb-3 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Replanifier
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {overdueTasks.length} tâche{overdueTasks.length > 1 ? 's' : ''} passée{overdueTasks.length > 1 ? 's' : ''} en attente
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: 'var(--bg-secondary)' }}
          aria-label="Fermer"
        >
          <X size={20} style={{ color: 'var(--text-primary)' }} />
        </button>
      </div>

      {/* Zone swipe cards */}
      <div className="flex-1 relative px-4">
        {overdueTasks.length === 0 || currentIndex >= overdueTasks.length ? (
          <div className="flex h-full flex-col items-center justify-center px-8 text-center">
            <div
              className="mb-4 flex h-20 w-20 items-center justify-center rounded-full"
              style={{ backgroundColor: `${settings.accentColor}22` }}
            >
              <Check size={40} style={{ color: settings.accentColor }} />
            </div>
            <h2 className="text-xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
              Tout est à jour !
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
              Aucune tâche passée en attente.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-6 py-3 font-semibold text-white"
              style={{ backgroundColor: settings.accentColor }}
            >
              Retour à l'agenda
            </button>
          </div>
        ) : (
          <>
            <div className="relative h-64 mt-4">
              {overdueTasks[currentIndex + 1] && (
                <div
                  className="absolute inset-0 translate-y-3 scale-95 rounded-3xl opacity-50"
                  style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}
                />
              )}

              <AnimatePresence>
                {currentTask && (
                  <SwipeCard
                    key={currentTask.id}
                    task={currentTask}
                    onSwipeRight={() => void handleSwipeRight(currentTask)}
                    onSwipeLeft={() => void handleSwipeLeft(currentTask)}
                    onSwipeUp={() => void handleSwipeUp(currentTask)}
                    onSwipeDown={() => void handleSwipeDown(currentTask)}
                  />
                )}
              </AnimatePresence>
            </div>

            <div className="text-center mt-6">
              <span className="text-sm tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {currentIndex + 1} / {overdueTasks.length}
              </span>
            </div>

            {/* 4 boutons d'action directs */}
            {currentTask && (
              <div className="mt-6 flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => void handleSwipeDown(currentTask)}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/20 text-red-500"
                  aria-label="Supprimer"
                >
                  <Trash2 size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSwipeLeft(currentTask)}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-500/20 text-gray-400"
                  aria-label="Boîte de réception"
                >
                  <Inbox size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSwipeUp(currentTask)}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-500/20 text-blue-500"
                  aria-label="Replanifier"
                >
                  <ArrowUp size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSwipeRight(currentTask)}
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-green-500/20 text-green-500"
                  aria-label="Terminée"
                >
                  <Check size={20} />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Planification automatique en un tap */}
      {overdueTasks.length > 0 && currentIndex < overdueTasks.length && (
        <div className="flex-shrink-0 px-4 pb-safe pb-8">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => void handleAutoReschedule()}
            className="flex w-full items-center justify-center gap-2 rounded-full py-4 min-h-[52px]"
            style={{ backgroundColor: settings.accentColor }}
          >
            <Sparkles size={18} className="text-white" />
            <span className="font-semibold text-white">
              Replanifie ta journée en un seul tap
            </span>
          </motion.button>
        </div>
      )}
    </motion.div>
  );
}
