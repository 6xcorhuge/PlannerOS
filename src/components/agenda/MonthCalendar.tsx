// Vue calendrier : les mois défilent à la verticale (du mois dernier à dans un an), avec des points de couleur
// pour les jours qui ont des tâches. Un appui choisit le jour.
// iPhone : révélée sous la feuille des tâches baissée ; iPad : à gauche des tâches.
import { useEffect, useMemo, useRef, useState } from 'react';
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek, subMonths } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { getTasksForDate, toLocalDateStr } from '@/lib/dateUtils';
import { passesFilter } from '@/lib/categories';

const BEFORE = 2, AFTER = 12;

export function MonthCalendar({ onPick, className = '' }: { onPick: (date: string) => void; className?: string }) {
  const { tasks, settings, selectedDate } = useAppStore(useShallow(s => ({ tasks: s.tasks, settings: s.settings, selectedDate: s.selectedDate })));
  const accent = settings.accentColor;
  const today = toLocalDateStr();
  const weekStartsOn = settings.firstDayOfWeek === 'monday' ? 1 : 0;
  // Les mois sont fixés à l'ouverture (autour du jour choisi) : choisir un jour ne fait pas sauter la liste
  const [anchor] = useState(() => startOfMonth(new Date(`${selectedDate}T12:00:00`)));
  const months = useMemo(() => Array.from({ length: BEFORE + AFTER + 1 }, (_, i) => addMonths(subMonths(anchor, BEFORE), i)), [anchor]);
  const heads = useMemo(() => eachDayOfInterval({ start: startOfWeek(anchor, { weekStartsOn }), end: endOfWeek(anchor, { weekStartsOn }) })
    .map(d => format(d, 'EEEEE', { locale: fr }).toUpperCase()), [anchor, weekStartsOn]);

  // Couleurs des tâches par jour (3 au plus), calculées une fois par rendu
  const colors = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const d of eachDayOfInterval({ start: months[0], end: endOfMonth(months[months.length - 1]) })) {
      const ds = toLocalDateStr(d);
      out.set(ds, [...new Set(getTasksForDate(tasks, ds).filter(t => passesFilter(t, settings.agendaFilter)).map(t => t.color))].slice(0, 3));
    }
    return out;
  }, [tasks, settings.agendaFilter, months]);

  // Ouvre sur le mois du jour choisi
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.querySelector<HTMLElement>(`[data-month="${format(anchor, 'yyyy-MM')}"]`)?.scrollIntoView({ block: 'start' });
  }, [anchor]);

  return (
    <div ref={scrollRef} className={`overflow-y-auto overflow-x-hidden overscroll-contain scroll-touch px-3 ${className}`} data-no-day-swipe aria-label="Calendrier">
      {/* Jours de la semaine, toujours visibles */}
      <div className="sticky top-0 z-[1] grid grid-cols-7 py-1.5 text-center text-[11px] font-semibold" style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-secondary)' }}>
        {heads.map((h, i) => <span key={i}>{h}</span>)}
      </div>
      {months.map(m => {
        const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(m), { weekStartsOn }), end: endOfWeek(endOfMonth(m), { weekStartsOn }) });
        return (
          <section key={m.toISOString()} data-month={format(m, 'yyyy-MM')} className="scroll-mt-8 pb-3">
            <h3 className="px-1 pb-1 pt-2 text-[17px] font-bold first-letter:uppercase" style={{ color: 'var(--text-primary)' }}>
              {format(m, 'MMMM yyyy', { locale: fr })}
            </h3>
            <div className="grid grid-cols-7 gap-y-1 text-center">
              {days.map(d => {
                if (!isSameMonth(d, m)) return <span key={d.toISOString()} />;
                const ds = toLocalDateStr(d);
                const sel = ds === selectedDate, isToday = ds === today;
                const cols = colors.get(ds) ?? [];
                return (
                  <button key={ds} type="button" onClick={() => onPick(ds)} aria-label={format(d, 'EEEE d MMMM', { locale: fr })} aria-pressed={sel}
                    className="flex flex-col items-center gap-0.5 py-0.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums"
                      style={{ backgroundColor: sel ? accent : 'transparent', color: sel ? '#fff' : isToday ? accent : ds < today ? 'var(--text-secondary)' : 'var(--text-primary)', boxShadow: isToday && !sel ? `inset 0 0 0 1.5px ${accent}` : undefined }}>
                      {format(d, 'd')}
                    </span>
                    <span className="flex h-1.5 gap-0.5">
                      {cols.map(c => <span key={c} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c }} />)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
