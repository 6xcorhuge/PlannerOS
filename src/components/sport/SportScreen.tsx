// Onglet Sport : séances importées de Hevy, comparées au sport prévu dans l'agenda.
// Même langage visuel que le reste de l'app (fond noir, cartes arrondies, couleur d'accent).
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, Clock, Dumbbell, RefreshCw, Trophy } from 'lucide-react';
import { addWeeks, format, startOfWeek } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { getTasksForDate, getWeekDays, toLocalDateStr } from '@/lib/dateUtils';
import {
  formatMinutes, isSportTask, personalRecords, workoutDate, workoutStats, type HevyExercise, type HevyWorkout,
} from '@/sport/hevy';
import { useHaptics } from '@/hooks/useHaptics';
import { HevyCard } from '@/components/settings/HevyCard';

const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

function setsSummary(e: HevyExercise): string {
  const work = e.sets.filter(s => s.type !== 'warmup');
  if (!work.length) return '';
  const parts = work.map(s => {
    if (s.distance_meters) return `${(s.distance_meters / 1000).toFixed(2)} km`;
    if (s.duration_seconds && !s.reps) return `${Math.round(s.duration_seconds)} s`;
    const reps = s.reps ?? 0;
    return s.weight_kg ? `${reps}×${s.weight_kg} kg` : `${reps}`;
  });
  const allSame = parts.every(p => p === parts[0]);
  return allSame && parts.length > 1 ? `${parts.length} × ${parts[0]}` : parts.join(' · ');
}

function WorkoutCard({ w, accent }: { w: HevyWorkout; accent: string }) {
  const [open, setOpen] = useState(false);
  const st = workoutStats(w);
  const start = new Date(w.start_time);
  return (
    <div className="rounded-2xl" style={{ backgroundColor: 'var(--bg-card)' }}>
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-3 p-4 text-left">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: `${accent}26` }}>
          <Dumbbell size={18} style={{ color: accent }} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{w.title || 'Séance'}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {format(start, 'EEE d MMM · HH:mm', { locale: fr })} · {formatMinutes(st.minutes)}
          </p>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{st.sets} séries</p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {st.km ? `${st.km} km` : st.volume ? `${st.volume} kg` : `${st.reps} réps`}
          </p>
        </div>
        <ChevronDown size={16} className="flex-shrink-0 transition-transform"
          style={{ color: 'var(--text-secondary)', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-2">
          {w.exercises.map(e => (
            <div key={`${e.index}-${e.exercise_template_id}`} className="flex items-baseline justify-between gap-3 rounded-xl px-3 py-2.5"
              style={{ backgroundColor: 'var(--bg-secondary)' }}>
              <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{e.title}</span>
              <span className="text-xs text-right" style={{ color: 'var(--text-secondary)' }}>{setsSummary(e)}</span>
            </div>
          ))}
          {w.description && (
            <p className="text-xs leading-relaxed px-1 pt-1" style={{ color: 'var(--text-secondary)' }}>{w.description}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function SportScreen() {
  const { tasks, settings } = useAppStore(useShallow(s => ({ tasks: s.tasks, settings: s.settings })));
  const { workouts, syncing, pull, connected } = useSportStore(useShallow(s => ({ workouts: s.workouts, syncing: s.syncing, pull: s.pull, connected: s.connected })));
  const [notice, setNotice] = useState<string | null>(null);
  const { vibrateLight } = useHaptics();
  const accent = settings.accentColor;
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showRecords, setShowRecords] = useState(false);

  const weekStart = startOfWeek(addWeeks(new Date(), weekOffset), { weekStartsOn: 1 });
  const days = getWeekDays(weekStart);
  const dayStrs = days.map(d => toLocalDateStr(d));
  const today = toLocalDateStr();

  const byDay = useMemo(() => {
    const m = new Map<string, HevyWorkout[]>();
    for (const w of workouts) {
      const d = workoutDate(w);
      m.set(d, [...(m.get(d) ?? []), w]);
    }
    return m;
  }, [workouts]);

  const planned = useMemo(
    () => new Set(dayStrs.filter(d => getTasksForDate(tasks, d).some(isSportTask))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, dayStrs.join()]
  );

  const weekWorkouts = dayStrs.flatMap(d => byDay.get(d) ?? []);
  const shown = selectedDay ? byDay.get(selectedDay) ?? [] : weekWorkouts;
  const totals = weekWorkouts.reduce(
    (acc, w) => { const s = workoutStats(w); acc.minutes += s.minutes; acc.sets += s.sets; acc.km += s.km; return acc; },
    { minutes: 0, sets: 0, km: 0 }
  );
  const plannedDone = [...planned].filter(d => byDay.has(d)).length;
  const records = useMemo(() => personalRecords(workouts).slice(0, 8), [workouts]);

  const weekLabel = weekOffset === 0 ? 'Cette semaine'
    : weekOffset === -1 ? 'La semaine dernière'
    : `Semaine du ${format(weekStart, 'd MMM', { locale: fr })}`;

  const changeWeek = (delta: number) => {
    vibrateLight();
    setSelectedDay(null);
    setWeekOffset(o => Math.min(0, o + delta));
  };

  if (!connected) {
    return (
      <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
        <div className="flex-shrink-0 px-4 pt-safe pt-4 pb-2">
          <h1 className="text-[30px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>Sport</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>Relie Hevy pour voir tes séances ici.</p>
        </div>
        <div className="flex-1 overflow-y-auto scroll-touch px-4 pb-32 space-y-3">
          <HevyCard onStatus={setNotice} />
          {notice && <p className="px-2 text-xs" style={{ color: 'var(--text-secondary)' }}>{notice}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      {/* En-tête */}
      <div className="flex-shrink-0 px-4 pt-safe pt-4 pb-2">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[30px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>Sport</h1>
          <button
            type="button"
            aria-label="Actualiser depuis Hevy"
            disabled={syncing || !settings.syncCode}
            onClick={() => settings.syncCode && void pull(settings.syncCode)}
            className="flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-60"
            style={{ backgroundColor: 'var(--bg-secondary)' }}
          >
            <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} style={{ color: 'var(--text-primary)' }} />
          </button>
        </div>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          {planned.size
            ? `${weekLabel} · ${plannedDone}/${planned.size} séance${planned.size > 1 ? 's' : ''} prévue${planned.size > 1 ? 's' : ''} faite${plannedDone > 1 ? 's' : ''}`
            : weekLabel}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto scroll-touch px-4 pb-32 space-y-4">
        {/* Semaine */}
        <div className="rounded-2xl py-2" style={{ backgroundColor: 'var(--bg-card)' }}>
          <div className="flex items-center gap-1 px-1">
            <button type="button" aria-label="Semaine précédente" onClick={() => changeWeek(-1)}
              className="flex h-9 w-7 items-center justify-center rounded-full flex-shrink-0">
              <ChevronLeft size={16} style={{ color: 'var(--text-secondary)' }} />
            </button>
            <div className="flex flex-1 items-center justify-around">
              {days.map((d, i) => {
                const ds = dayStrs[i];
                const done = byDay.has(ds);
                const isPlanned = planned.has(ds);
                const isSel = selectedDay === ds;
                const isToday = ds === today;
                return (
                  <button key={ds} type="button"
                    onClick={() => { vibrateLight(); setSelectedDay(isSel ? null : ds); }}
                    className="flex flex-col items-center gap-1 py-1 min-w-[40px] min-h-[44px]">
                    <span className="text-[11px] font-medium"
                      style={{ color: isToday ? accent : 'var(--text-secondary)' }}>{DAY_LETTERS[i]}</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full text-[15px] font-bold leading-none"
                      style={{
                        backgroundColor: done ? accent : isSel ? 'var(--bg-secondary)' : 'transparent',
                        color: done ? '#FFFFFF' : 'var(--text-primary)',
                        boxShadow: isSel ? `0 0 0 2px ${accent}` : isPlanned && !done ? `inset 0 0 0 1.5px ${accent}` : 'none',
                        opacity: !done && ds > today ? 0.6 : 1,
                      }}>
                      {format(d, 'd')}
                    </span>
                  </button>
                );
              })}
            </div>
            <button type="button" aria-label="Semaine suivante" onClick={() => changeWeek(1)} disabled={weekOffset === 0}
              className="flex h-9 w-7 items-center justify-center rounded-full flex-shrink-0 disabled:opacity-30">
              <ChevronRight size={16} style={{ color: 'var(--text-secondary)' }} />
            </button>
          </div>
        </div>

        {/* Chiffres de la semaine */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'Séances', value: String(weekWorkouts.length) },
            { label: 'Durée', value: formatMinutes(totals.minutes) },
            totals.km ? { label: 'Distance', value: `${Math.round(totals.km * 10) / 10} km` } : { label: 'Séries', value: String(totals.sets) },
          ].map(t => (
            <div key={t.label} className="rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-card)' }}>
              <p className="text-[11px] uppercase font-semibold" style={{ color: 'var(--text-secondary)' }}>{t.label}</p>
              <p className="text-xl font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>{t.value}</p>
            </div>
          ))}
        </div>

        {/* Séances */}
        <div className="space-y-2">
          <h3 className="px-2 pb-0.5 text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {selectedDay ? format(new Date(`${selectedDay}T12:00`), 'EEEE d MMMM', { locale: fr }) : 'Séances'}
          </h3>
          {shown.length ? shown.map(w => <WorkoutCard key={w.id} w={w} accent={accent} />) : (
            <div className="rounded-2xl p-4 flex items-center gap-3" style={{ backgroundColor: 'var(--bg-card)' }}>
              <Clock size={18} style={{ color: 'var(--text-secondary)' }} />
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {selectedDay && planned.has(selectedDay) && selectedDay < today
                  ? 'Séance prévue, rien reçu de Hevy ce jour-là.'
                  : 'Aucune séance enregistrée.'}
              </p>
            </div>
          )}
        </div>

        {/* Records */}
        {records.length > 0 && (
          <div className="rounded-2xl" style={{ backgroundColor: 'var(--bg-card)' }}>
            <button type="button" onClick={() => setShowRecords(v => !v)} className="w-full flex items-center gap-3 p-4 text-left">
              <Trophy size={18} style={{ color: accent }} />
              <span className="flex-1 text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>Records par exercice</span>
              <ChevronDown size={16} className="transition-transform"
                style={{ color: 'var(--text-secondary)', transform: showRecords ? 'rotate(180deg)' : 'none' }} />
            </button>
            {showRecords && (
              <div className="px-4 pb-4 space-y-2">
                {records.map(r => (
                  <div key={r.title} className="flex items-baseline justify-between gap-3 rounded-xl px-3 py-2.5"
                    style={{ backgroundColor: 'var(--bg-secondary)' }}>
                    <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{r.title}</span>
                    <span className="text-xs text-right" style={{ color: 'var(--text-secondary)' }}>
                      {r.bestWeight ? `${r.bestWeight} kg · ` : ''}{r.bestReps} réps max · {r.sessions} séance{r.sessions > 1 ? 's' : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
