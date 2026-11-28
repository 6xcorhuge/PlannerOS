// Minuteur Focus plein écran (équivalent one sec) avec respiration 5s et décompte
import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { X, Play, Pause, SkipForward } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { playFocusEndSound } from '@/lib/audio';
import { toLocalDateStr } from '@/lib/dateUtils';
import { useHaptics } from '@/hooks/useHaptics';
import { DynamicIcon } from '@/components/common/DynamicIcon';

type FocusPhase = 'breathing' | 'countdown' | 'done';

export function FocusTimer() {
  const { focusTaskId, tasks, stopFocus, toggleTaskComplete, settings } = useAppStore(
    useShallow(state => ({
      focusTaskId: state.focusTaskId,
      tasks: state.tasks,
      stopFocus: state.stopFocus,
      toggleTaskComplete: state.toggleTaskComplete,
      settings: state.settings,
    }))
  );
  const { vibrateSuccess } = useHaptics();

  const baseId = focusTaskId?.includes('__') ? focusTaskId.split('__')[0] : focusTaskId;
  const task = tasks.find(t => t.id === baseId);

  const [phase, setPhase] = useState<FocusPhase>('breathing');
  const [breathSeconds, setBreathSeconds] = useState(5);
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [isPaused, setIsPaused] = useState(false);

  // Réinitialiser lorsque focusTaskId change
  useEffect(() => {
    if (task) {
      setPhase('breathing');
      setBreathSeconds(5);
      setRemainingSeconds((task.durationMinutes || 25) * 60);
      setIsPaused(false);
    }
  }, [focusTaskId, task]);

  // Exercice de respiration de 5 secondes avant de démarrer
  useEffect(() => {
    if (!focusTaskId || phase !== 'breathing') return;

    const interval = setInterval(() => {
      setBreathSeconds(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          setPhase('countdown');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [focusTaskId, phase]);

  // Décompte en temps réel
  useEffect(() => {
    if (!focusTaskId || phase !== 'countdown' || isPaused) return;

    const interval = setInterval(() => {
      setRemainingSeconds(s => {
        if (s <= 1) {
          clearInterval(interval);
          setPhase('done');
          if (settings.soundEnabled) playFocusEndSound();
          vibrateSuccess();
          return 0;
        }
        return s - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [focusTaskId, phase, isPaused, settings.soundEnabled, vibrateSuccess]);

  const handleComplete = useCallback(async () => {
    if (focusTaskId && task) {
      await toggleTaskComplete(focusTaskId, task.date ?? toLocalDateStr());
    }
    stopFocus();
  }, [focusTaskId, task, toggleTaskComplete, stopFocus]);

  if (!focusTaskId || !task) return null;

  const totalSeconds = Math.max(60, task.durationMinutes * 60);
  const progress = phase === 'countdown' ? 1 - remainingSeconds / totalSeconds : 0;
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  const circumference = 2 * Math.PI * 110;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center"
      style={{ backgroundColor: '#000000' }}
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        onClick={stopFocus}
        className="absolute top-safe right-6 flex h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: '#1C1C1E' }}
        aria-label="Quitter le mode Focus"
      >
        <X size={20} color="#8E8E93" />
      </motion.button>

      <div className="mb-10 text-center px-8">
        <div
          className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 mb-3"
          style={{ backgroundColor: `${task.color}25` }}
        >
          <DynamicIcon name={task.icon} size={16} color={task.color} />
          <span className="text-xs font-semibold" style={{ color: task.color }}>
            Mode Focus
          </span>
        </div>
        <h1 className="text-2xl font-bold text-white">{task.title}</h1>
      </div>

      <div className="relative flex items-center justify-center h-[260px] w-[260px]">
        <svg width="260" height="260" className="absolute">
          <circle cx="130" cy="130" r="110" fill="none" stroke="#1C1C1E" strokeWidth="8" />
          {phase === 'countdown' && (
            <motion.circle
              cx="130"
              cy="130"
              r="110"
              fill="none"
              stroke={task.color}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 130 130)"
              transition={{ duration: 0.6, ease: 'linear' }}
            />
          )}
        </svg>

        {phase === 'breathing' && (
          <motion.div
            animate={{ scale: [1, 1.28, 1] }}
            transition={{ duration: 5, ease: 'easeInOut' }}
            className="h-44 w-44 rounded-full flex flex-col items-center justify-center text-center px-4"
            style={{
              backgroundColor: `${task.color}22`,
              border: `3px solid ${task.color}`,
            }}
          >
            <span className="text-lg font-bold text-white">Prends une grande inspiration</span>
            <span className="text-sm mt-1 tabular-nums" style={{ color: '#8E8E93' }}>
              {breathSeconds}s
            </span>
          </motion.div>
        )}

        {phase === 'countdown' && (
          <div className="h-44 w-44 flex flex-col items-center justify-center">
            <span className="text-5xl font-bold text-white tabular-nums">
              {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
            </span>
            <span className="text-sm mt-2" style={{ color: '#8E8E93' }}>
              {isPaused ? 'En pause' : 'Concentration'}
            </span>
          </div>
        )}

        {phase === 'done' && (
          <motion.div
            initial={{ scale: 0.6 }}
            animate={{ scale: 1 }}
            className="h-44 w-44 flex flex-col items-center justify-center"
          >
            <span className="text-5xl">🎉</span>
            <span className="text-base mt-2 font-semibold text-white">Session terminée !</span>
          </motion.div>
        )}
      </div>

      <div className="mt-10 flex items-center gap-6">
        {phase === 'countdown' && (
          <>
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setIsPaused(p => !p)}
              className="flex h-16 w-16 items-center justify-center rounded-full"
              style={{ backgroundColor: '#1C1C1E' }}
              aria-label={isPaused ? 'Reprendre' : 'Pause'}
            >
              {isPaused ? <Play size={26} color="#FFFFFF" /> : <Pause size={26} color="#FFFFFF" />}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setPhase('done')}
              className="flex h-12 w-12 items-center justify-center rounded-full"
              style={{ backgroundColor: '#1C1C1E' }}
              aria-label="Terminer la session"
            >
              <SkipForward size={20} color="#8E8E93" />
            </motion.button>
          </>
        )}

        {phase === 'done' && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => void handleComplete()}
            className="rounded-full px-8 py-4"
            style={{ backgroundColor: task.color }}
          >
            <span className="font-bold text-white text-base">Marquer comme terminée</span>
          </motion.button>
        )}
      </div>

      {phase === 'breathing' && (
        <button
          type="button"
          onClick={() => setPhase('countdown')}
          className="mt-8 text-sm font-medium"
          style={{ color: '#8E8E93' }}
        >
          Passer la respiration →
        </button>
      )}
    </motion.div>
  );
}
