// Tâches qui se chevauchent : côte à côte, chacune à sa vraie heure de début et à sa vraie durée
// (une tâche qui commence 15 min plus tard est décalée vers le bas ; une tâche plus longue est plus haute).
// Elles restent dans la colonne des tuiles : le rail et la colonne des heures sont libres.
import { motion } from 'framer-motion';
import { Check, Layers } from 'lucide-react';
import type { TaskItem, DisplayDensity } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { playCompletionSound } from '@/lib/audio';
import { minutesToTime, timeToMinutes } from '@/lib/dateUtils';
import { setOverride } from '@/lib/prefs';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import { minCardHeight, pxPerMinute } from './timeline';

interface OverlapGroupProps {
  tasks: TaskItem[];
  date: string;
  onDetailOpen: (task: TaskItem) => void;
  /** Créneau passé ou entièrement fait : cartes en retrait */
  compact?: boolean;
  density?: DisplayDensity;
}

function isDone(task: TaskItem, date: string): boolean {
  return task.recurrence !== 'none' ? task.completedDates?.includes(date) ?? false : task.completed;
}

const GAP = 6;
const LABEL_H = 22;

/** Place chaque tâche : décalage vertical, hauteur, et colonne (deux tâches qui ne se touchent pas peuvent partager une colonne) */
function layout(tasks: TaskItem[], density: DisplayDensity) {
  const ppm = pxPerMinute(density);
  const minH = minCardHeight(density);
  const start0 = Math.min(...tasks.map(t => timeToMinutes(t.startTime!)));
  const sorted = [...tasks].sort((a, b) => timeToMinutes(a.startTime!) - timeToMinutes(b.startTime!) || b.durationMinutes - a.durationMinutes);
  const colBottom: number[] = [];
  const placed = sorted.map(task => {
    const top = (timeToMinutes(task.startTime!) - start0) * ppm;
    const height = Math.max(minH, task.durationMinutes * ppm);
    let col = colBottom.findIndex(b => b <= top + 1); // tâches qui se suivent : même colonne
    if (col < 0) { col = colBottom.length; colBottom.push(0); }
    colBottom[col] = top + height;
    return { task, top, height, col };
  });
  return { placed, cols: colBottom.length, height: Math.max(...placed.map(p => p.top + p.height)), start0 };
}

export function OverlapGroup({ tasks, date, onDetailOpen, compact = false, density = 'complete' }: OverlapGroupProps) {
  const minimal = density === 'minimal';
  const toggleTaskComplete = useAppStore(state => state.toggleTaskComplete);
  const settings = useAppStore(state => state.settings);
  const { vibrateSuccess } = useHaptics();

  const complete = async (task: TaskItem) => {
    if (task.source === 'calendar_ics') setOverride(task.id, { done: !task.completed });
    if (!isDone(task, date)) {
      vibrateSuccess();
      if (settings.soundEnabled) playCompletionSound(settings.soundPreset);
    }
    await toggleTaskComplete(task.id, date);
  };

  const { placed, cols, height, start0 } = layout(tasks, density);
  const end = Math.max(...tasks.map(t => timeToMinutes(t.startTime!) + t.durationMinutes));
  const allDone = tasks.every(t => isDone(t, date));

  return (
    <div className={`relative z-[1] flex ${minimal ? 'gap-3 px-3 py-0.5' : 'gap-2 px-2 py-1'}`} data-tl-start={start0} data-tl-end={end}>
      {/* Heure de début du groupe, alignée sur la bulle (vue minimaliste : comme les autres lignes, sans bulle) */}
      <div className={`flex flex-shrink-0 justify-end ${minimal ? 'h-[22px] w-11 items-center' : 'h-9 w-[38px] items-center'}`}>
        <span data-tl-label className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          {minutesToTime(start0)}
        </span>
      </div>
      {/* Bulle sur le rail */}
      {!minimal && <div className="flex w-9 flex-shrink-0 justify-center">
        <div className="flex h-9 w-9 items-center justify-center rounded-full"
          style={{ background: 'linear-gradient(var(--bg-secondary), var(--bg-secondary))', boxShadow: 'inset 0 0 0 2px var(--border-subtle)' }}>
          <Layers size={16} style={{ color: 'var(--text-secondary)' }} />
        </div>
      </div>}

      <div className="min-w-0 flex-1">
        <p className="flex items-center justify-center gap-1 text-[11px] font-semibold" style={{ height: LABEL_H, color: 'var(--text-secondary)' }}>
          {tasks.length} tâches en même temps{compact && allDone ? ' · toutes faites ✓' : ''}
        </p>
        <div className="relative" style={{ height }}>
          {placed.map(({ task, top, height: h, col }) => {
            const done = isDone(task, date);
            const isICS = task.source === 'calendar_ics';
            const tEnd = minutesToTime(timeToMinutes(task.startTime!) + task.durationMinutes);
            const width = `calc((100% - ${(cols - 1) * GAP}px) / ${cols})`;
            return (
              <motion.div
                key={task.id}
                whileTap={{ scale: 0.97 }}
                onClick={() => onDetailOpen(task)}
                className={`absolute flex cursor-pointer flex-col gap-0.5 overflow-hidden select-none ${minimal ? 'rounded-xl px-2.5 py-1.5' : 'rounded-2xl py-2 pl-2.5 pr-1'}`}
                style={{
                  top, height: h - 4, width, left: `calc(${col} * (${width} + ${GAP}px))`,
                  backgroundColor: 'var(--bg-secondary)',
                  border: isICS ? `1.5px dashed ${task.color}70` : '1px solid var(--border-subtle)',
                  boxShadow: `inset 3px 0 0 ${task.color}`,
                  opacity: done ? 0.58 : compact ? 0.5 : 1,
                }}
              >
                <div className="flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    {!minimal && (
                      <div className="flex items-center gap-1">
                        <DynamicIcon name={task.icon} size={13} color={task.color} />
                        <span className="truncate text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {cols >= 3 ? task.startTime : `${task.startTime}–${tEnd}`}
                        </span>

                      </div>
                    )}
                    <span
                      className={`mt-0.5 block text-[13px] font-semibold leading-snug ${minimal || h < 74 ? 'line-clamp-1' : h < 104 ? 'line-clamp-2' : 'line-clamp-4'}`}
                      style={{ color: done ? 'var(--text-secondary)' : 'var(--text-primary)', textDecoration: done ? 'line-through' : 'none' }}
                    >
                      {task.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); void complete(task); }}
                    className="-mr-0.5 -mt-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full"
                    aria-label={done ? 'Marquer comme non terminée' : 'Marquer comme terminée'}
                  >
                    <div className="flex h-5 w-5 items-center justify-center rounded-full border-2"
                      style={{ borderColor: task.color, backgroundColor: done ? task.color : 'transparent' }}>
                      {done && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                    </div>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
