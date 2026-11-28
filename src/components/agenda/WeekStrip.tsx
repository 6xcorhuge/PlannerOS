// Bandeau 7 jours avec swipe horizontal et indicateurs colorés des tâches
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { getWeekDays, getTasksForDate, toLocalDateStr } from '@/lib/dateUtils';
import { format, isToday, parseISO, differenceInCalendarWeeks } from 'date-fns';
import { fr, enUS } from 'date-fns/locale';

export function WeekStrip() {
  const { selectedDate, setSelectedDate, tasks, settings } = useAppStore(
    useShallow(state => ({
      selectedDate: state.selectedDate,
      setSelectedDate: state.setSelectedDate,
      tasks: state.tasks,
      settings: state.settings,
    }))
  );

  const [weekOffset, setWeekOffset] = useState(0);

  // Synchroniser le bandeau si selectedDate change via le sélecteur mensuel
  useEffect(() => {
    const diff = differenceInCalendarWeeks(parseISO(selectedDate), new Date(), {
      weekStartsOn: settings.firstDayOfWeek === 'monday' ? 1 : 0,
    });
    setWeekOffset(diff);
  }, [selectedDate, settings.firstDayOfWeek]);

  const referenceDate = new Date();
  referenceDate.setDate(referenceDate.getDate() + weekOffset * 7);

  const weekDays = getWeekDays(referenceDate, settings.firstDayOfWeek === 'monday');
  const locale = settings.language === 'en' ? enUS : fr;

  const handleDayPress = (date: Date) => {
    setSelectedDate(toLocalDateStr(date));
  };

  return (
    <motion.div
      className="flex items-center gap-1 px-2 pb-2"
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.2}
      onDragEnd={(_, info) => {
        if (info.offset.x < -50) setWeekOffset(w => w + 1);
        else if (info.offset.x > 50) setWeekOffset(w => w - 1);
      }}
    >
      {/* Bouton semaine précédente */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.85 }}
        onClick={() => setWeekOffset(w => w - 1)}
        className="flex h-9 w-7 items-center justify-center rounded-full flex-shrink-0"
        aria-label="Semaine précédente"
      >
        <ChevronLeft size={16} style={{ color: 'var(--text-secondary)' }} />
      </motion.button>

      {/* 7 Jours */}
      <div className="flex flex-1 items-center justify-around">
        {weekDays.map((day, idx) => {
          const dateStr = toLocalDateStr(day);
          const isSelected = dateStr === selectedDate;
          const isTodayDay = isToday(day);
          const dayTasks = getTasksForDate(tasks, dateStr);
          const taskColors = [...new Set(dayTasks.slice(0, 3).map(t => t.color))];
          const dayLabel = format(day, 'EEE', { locale }).replace('.', '');
          const dayNum = format(day, 'd');

          return (
            <motion.button
              key={idx}
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => handleDayPress(day)}
              className="flex flex-col items-center gap-1 py-1 min-w-[40px] min-h-[44px]"
            >
              {/* Jour abrégé (lun., mar., etc.) */}
              <span
                className="text-[11px] font-medium"
                style={{
                  color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {dayLabel}.
              </span>

              {/* Numéro du jour dans cercle si sélectionné */}
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full transition-colors"
                style={{
                  backgroundColor: isSelected ? settings.accentColor : 'transparent',
                }}
              >
                <span
                  className="text-[15px] font-bold leading-none"
                  style={{
                    color: isSelected
                      ? '#FFFFFF'
                      : isTodayDay
                      ? settings.accentColor
                      : 'var(--text-primary)',
                  }}
                >
                  {dayNum}
                </span>
              </div>

              {/* Mini indicateurs de tâches */}
              <div className="flex gap-0.5 h-2 items-center">
                {taskColors.map((color, ci) => (
                  <div
                    key={ci}
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                ))}
                {taskColors.length === 0 && (
                  <div className="h-1.5 w-1.5 rounded-full opacity-0" />
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Bouton semaine suivante */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.85 }}
        onClick={() => setWeekOffset(w => w + 1)}
        className="flex h-9 w-7 items-center justify-center rounded-full flex-shrink-0"
        aria-label="Semaine suivante"
      >
        <ChevronRight size={16} style={{ color: 'var(--text-secondary)' }} />
      </motion.button>
    </motion.div>
  );
}
