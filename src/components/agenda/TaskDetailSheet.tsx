// Fiche détaillée d'une tâche (bottom sheet avec ajustement rapide -15/+15m, Focus, sous-tâches)
import { motion, AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import {
  X, Trash2, Copy, Inbox, Clock, Calendar, Zap,
  Edit3, ChevronRight, CheckSquare, Square, Play, Minus, Plus, ArrowRight
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import type { TaskItem, SubTask } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { formatDuration, timeToMinutes, minutesToTime, toLocalDateStr } from '@/lib/dateUtils';
import { DynamicIcon } from '@/components/common/DynamicIcon';

interface TaskDetailSheetProps {
  task: TaskItem | null;
  date: string;
  onClose: () => void;
}

const ENERGY_LABELS: Record<number, string> = {
  [-1]: '⚡ Recharge (-1)',
  0: '— Neutre (0)',
  1: '🔥 Faible (1)',
  2: '🔥🔥 Modéré (2)',
  3: '🔥🔥🔥 Élevé (3)',
};

export function TaskDetailSheet({ task, date, onClose }: TaskDetailSheetProps) {
  const {
    tasks, deleteTask, duplicateTask, moveTaskToInbox,
    openEditModal, startFocus, updateTask, rescheduleTask, settings,
  } = useAppStore(
    useShallow(state => ({
      tasks: state.tasks,
      deleteTask: state.deleteTask,
      duplicateTask: state.duplicateTask,
      moveTaskToInbox: state.moveTaskToInbox,
      openEditModal: state.openEditModal,
      startFocus: state.startFocus,
      updateTask: state.updateTask,
      rescheduleTask: state.rescheduleTask,
      settings: state.settings,
    }))
  );
  const { vibrateMedium, vibrateError } = useHaptics();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!task) return null;

  // Récupérer la version la plus fraîche depuis le store (pour les sous-tâches ou horaires)
  const baseId = task.id.includes('__') ? task.id.split('__')[0] : task.id;
  const liveTask = tasks.find(t => t.id === baseId) ?? task;

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    vibrateError();
    await deleteTask(liveTask.id);
    onClose();
  };

  const handleDuplicate = async () => {
    vibrateMedium();
    await duplicateTask(liveTask.id);
    onClose();
  };

  const handleMoveToInbox = async () => {
    vibrateMedium();
    await moveTaskToInbox(liveTask.id);
    onClose();
  };

  const handleShiftTime = async (deltaMinutes: number) => {
    if (!liveTask.startTime) return;
    vibrateMedium();
    const newMins = Math.max(0, Math.min(23 * 60 + 45, timeToMinutes(liveTask.startTime) + deltaMinutes));
    await updateTask(liveTask.id, { startTime: minutesToTime(newMins) });
  };

  const handleMoveTomorrow = async () => {
    vibrateMedium();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    await rescheduleTask(liveTask.id, toLocalDateStr(tomorrow), liveTask.startTime);
    onClose();
  };

  const handleEdit = () => {
    openEditModal(liveTask);
    onClose();
  };

  const handleFocus = () => {
    startFocus(liveTask.id);
    onClose();
  };

  const handleSubtaskToggle = async (subtask: SubTask) => {
    const updatedSubtasks = liveTask.subtasks.map(s =>
      s.id === subtask.id ? { ...s, completed: !s.completed } : s
    );
    await updateTask(liveTask.id, { subtasks: updatedSubtasks });
  };

  return (
    <AnimatePresence>
      {task && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60"
            onClick={onClose}
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 35 }}
            className="fixed bottom-0 left-0 right-0 z-50 overflow-hidden rounded-t-3xl pb-safe mx-auto max-w-md"
            style={{ backgroundColor: 'var(--bg-card)', maxHeight: '88vh' }}
          >
            {/* En-tête coloré */}
            <div
              className="flex items-center gap-4 px-5 py-4"
              style={{ backgroundColor: `${liveTask.color}25` }}
            >
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl flex-shrink-0"
                style={{ backgroundColor: `${liveTask.color}30` }}
              >
                <DynamicIcon name={liveTask.icon} size={28} color={liveTask.color} />
              </div>

              <div className="flex-1 overflow-hidden">
                <h2 className="text-xl font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {liveTask.title}
                </h2>
                <div className="flex items-center gap-2 mt-0.5">
                  {liveTask.startTime && (
                    <span className="text-sm tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {liveTask.startTime} – {minutesToTime(timeToMinutes(liveTask.startTime) + liveTask.durationMinutes)}
                    </span>
                  )}
                  <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                    · {formatDuration(liveTask.durationMinutes)}
                  </span>
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.88 }}
                onClick={onClose}
                className="flex h-11 w-11 items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--bg-secondary)' }}
                aria-label="Fermer"
              >
                <X size={18} style={{ color: 'var(--text-secondary)' }} />
              </motion.button>
            </div>

            <div className="overflow-y-auto scroll-touch px-5 pb-8" style={{ maxHeight: 'calc(88vh - 90px)' }}>
              {/* Bouton Focus */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={handleFocus}
                className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 min-h-[48px]"
                style={{ backgroundColor: `${settings.accentColor}22` }}
              >
                <Play size={18} style={{ color: settings.accentColor }} />
                <span className="font-semibold" style={{ color: settings.accentColor }}>
                  Lancer le Mode Focus (one sec)
                </span>
              </motion.button>

              {/* Ajustement rapide horaire (-15m / +15m / Demain) */}
              {liveTask.startTime && (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleShiftTime(-15)}
                    className="flex items-center justify-center gap-1 rounded-xl py-2.5 text-xs font-semibold min-h-[44px]"
                    style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                  >
                    <Minus size={14} /> 15 min
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => handleShiftTime(15)}
                    className="flex items-center justify-center gap-1 rounded-xl py-2.5 text-xs font-semibold min-h-[44px]"
                    style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                  >
                    <Plus size={14} /> 15 min
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={handleMoveTomorrow}
                    className="flex items-center justify-center gap-1 rounded-xl py-2.5 text-xs font-semibold min-h-[44px]"
                    style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                  >
                    Demain <ArrowRight size={14} />
                  </motion.button>
                </div>
              )}

              {/* Infos */}
              <div className="mt-4 space-y-2">
                <div className="flex items-center gap-3">
                  <Calendar size={16} style={{ color: 'var(--text-secondary)' }} />
                  <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {liveTask.date ?? date}
                  </span>
                </div>
                {liveTask.energyLevel !== 0 && (
                  <div className="flex items-center gap-3">
                    <Zap size={16} style={{ color: 'var(--text-secondary)' }} />
                    <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                      {ENERGY_LABELS[liveTask.energyLevel] ?? '—'}
                    </span>
                  </div>
                )}
                {liveTask.recurrence !== 'none' && (
                  <div className="flex items-center gap-3">
                    <Clock size={16} style={{ color: 'var(--text-secondary)' }} />
                    <span className="text-sm capitalize" style={{ color: 'var(--text-primary)' }}>
                      Récurrence : {liveTask.recurrence}
                    </span>
                  </div>
                )}
              </div>

              {/* Notes */}
              {liveTask.notes && (
                <div className="mt-4 rounded-xl p-3" style={{ backgroundColor: 'var(--bg-secondary)' }}>
                  <p className="text-sm whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                    {liveTask.notes}
                  </p>
                </div>
              )}

              {/* Sous-tâches */}
              {liveTask.subtasks.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold uppercase mb-2" style={{ color: 'var(--text-secondary)' }}>
                    Sous-tâches
                  </h3>
                  <div className="space-y-2">
                    {liveTask.subtasks.map(subtask => (
                      <motion.button
                        key={subtask.id}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleSubtaskToggle(subtask)}
                        className="flex w-full items-center gap-3 rounded-xl p-3 min-h-[44px]"
                        style={{ backgroundColor: 'var(--bg-secondary)' }}
                      >
                        {subtask.completed ? (
                          <CheckSquare size={18} style={{ color: liveTask.color }} />
                        ) : (
                          <Square size={18} style={{ color: 'var(--text-secondary)' }} />
                        )}
                        <span
                          className="text-sm text-left flex-1"
                          style={{
                            color: subtask.completed ? 'var(--text-secondary)' : 'var(--text-primary)',
                            textDecoration: subtask.completed ? 'line-through' : 'none',
                          }}
                        >
                          {subtask.title}
                        </span>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="mt-5 space-y-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={handleEdit}
                  className="flex w-full items-center gap-3 rounded-xl px-4 py-3 min-h-[46px]"
                  style={{ backgroundColor: 'var(--bg-secondary)' }}
                >
                  <Edit3 size={18} style={{ color: 'var(--text-secondary)' }} />
                  <span className="text-sm flex-1 text-left" style={{ color: 'var(--text-primary)' }}>
                    Modifier
                  </span>
                  <ChevronRight size={16} style={{ color: 'var(--border-subtle)' }} />
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={handleDuplicate}
                  className="flex w-full items-center gap-3 rounded-xl px-4 py-3 min-h-[46px]"
                  style={{ backgroundColor: 'var(--bg-secondary)' }}
                >
                  <Copy size={18} style={{ color: 'var(--text-secondary)' }} />
                  <span className="text-sm flex-1 text-left" style={{ color: 'var(--text-primary)' }}>
                    Dupliquer
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={handleMoveToInbox}
                  className="flex w-full items-center gap-3 rounded-xl px-4 py-3 min-h-[46px]"
                  style={{ backgroundColor: 'var(--bg-secondary)' }}
                >
                  <Inbox size={18} style={{ color: 'var(--text-secondary)' }} />
                  <span className="text-sm flex-1 text-left" style={{ color: 'var(--text-primary)' }}>
                    Déplacer dans la Boîte
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={handleDelete}
                  className="flex w-full items-center gap-3 rounded-xl px-4 py-3 min-h-[46px]"
                  style={{ backgroundColor: confirmDelete ? '#F27979' : 'var(--bg-secondary)' }}
                >
                  <Trash2 size={18} color={confirmDelete ? '#fff' : '#F27979'} />
                  <span
                    className="text-sm flex-1 text-left font-medium"
                    style={{ color: confirmDelete ? '#fff' : '#F27979' }}
                  >
                    {confirmDelete ? 'Confirmer la suppression' : 'Supprimer'}
                  </span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
