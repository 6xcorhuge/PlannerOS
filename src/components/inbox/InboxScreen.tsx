// Boîte de réception – tâches non planifiées (capture déstructurée)
import { motion, AnimatePresence } from 'framer-motion';
import { Inbox, Plus, Calendar } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import { formatDuration, minutesToTime, toLocalDateStr } from '@/lib/dateUtils';

export function InboxScreen() {
  const { tasks, settings, openCreateModal, openEditModal, selectedDate } = useAppStore(
    useShallow(state => ({
      tasks: state.tasks,
      settings: state.settings,
      openCreateModal: state.openCreateModal,
      openEditModal: state.openEditModal,
      selectedDate: state.selectedDate,
    }))
  );
  const { vibrateMedium } = useHaptics();

  const inboxTasks = tasks.filter(t => t.date === null);

  const handleScheduleTask = (taskId: string) => {
    vibrateMedium();
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      // Aujourd'hui : prochain quart d'heure ; autre jour : 9h
      let startTime = '09:00';
      if (selectedDate === toLocalDateStr()) {
        const now = new Date();
        const next = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 15) * 15;
        startTime = minutesToTime(Math.min(next, 23 * 60 + 45));
      }
      openEditModal(task, { date: selectedDate, startTime });
    }
  };

  const handleAddTask = () => {
    vibrateMedium();
    openCreateModal({ date: null, startTime: null });
  };

  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      {/* En-tête */}
      <div className="flex-shrink-0 px-4 pt-safe pt-4 pb-2">
        <h1 className="text-[30px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Boîte de réception
        </h1>
        {inboxTasks.length > 0 && (
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {inboxTasks.length} tâche{inboxTasks.length > 1 ? 's' : ''} en attente de planification
          </p>
        )}
      </div>

      {/* Contenu */}
      <div className="flex-1 overflow-y-auto scroll-touch px-4 pb-32 flex flex-col">
        {inboxTasks.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-1 flex-col items-center justify-center pb-16 text-center"
          >
            <div className="mb-5 flex h-24 w-24 items-center justify-center">
              <Inbox size={80} strokeWidth={1.8} style={{ color: settings.accentColor }} />
            </div>

            <h2 className="text-lg font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
              Vos pensées déstructurées
            </h2>
            <p className="text-sm mb-7 max-w-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Capturez vos tâches et pensées au fur et à mesure qu'elles surviennent. Déplacez-les vers votre ligne de temps dès que tout est prêt pour planifier.
            </p>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={handleAddTask}
              className="flex items-center gap-2.5 rounded-full px-6 py-3.5 min-h-[48px]"
              style={{ backgroundColor: `${settings.accentColor}26` }}
            >
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full"
                style={{ backgroundColor: settings.accentColor }}
              >
                <Plus size={13} color="#000000" strokeWidth={3} />
              </span>
              <span className="font-semibold text-[15px]" style={{ color: settings.accentColor }}>
                Nouvelle tâche de la boîte
              </span>
            </motion.button>
          </motion.div>
        ) : (
          <AnimatePresence mode="popLayout">
            <div className="space-y-3 pt-2">
              {inboxTasks.map((task) => (
                <motion.div
                  key={task.id}
                  layout
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -50 }}
                  onClick={() => openEditModal(task)}
                  className="flex items-center gap-3 rounded-2xl p-3.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${task.color}25` }}
                  >
                    <DynamicIcon name={task.icon} size={20} color={task.color} />
                  </div>

                  <div className="flex-1 overflow-hidden">
                    <span className="block text-[15px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {task.title}
                    </span>
                    <span className="block text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                      {formatDuration(task.durationMinutes)}
                      {task.notes ? ` · ${task.notes}` : ''}
                    </span>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleScheduleTask(task.id);
                    }}
                    className="flex flex-shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 min-h-[40px]"
                    style={{ backgroundColor: `${settings.accentColor}22` }}
                  >
                    <Calendar size={14} style={{ color: settings.accentColor }} />
                    <span className="text-xs font-semibold" style={{ color: settings.accentColor }}>
                      Planifier
                    </span>
                  </motion.button>
                </motion.div>
              ))}

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={handleAddTask}
                className="flex w-full items-center gap-3 rounded-2xl p-3.5"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px dashed var(--border-subtle)',
                }}
              >
                <div
                  className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'var(--bg-secondary)' }}
                >
                  <Plus size={20} style={{ color: 'var(--text-secondary)' }} />
                </div>
                <span className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
                  Ajouter une tâche…
                </span>
              </motion.button>
            </div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
