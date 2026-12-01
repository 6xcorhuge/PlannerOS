// Onglet Sport : même en-tête et même bandeau que l'Agenda, puis le coup d'œil de la semaine,
// les séances (prévues, faites, manquées) et les records. Séances importées de Hevy.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Flame, RefreshCw, Trophy, X, Pencil } from 'lucide-react';
import { addWeeks, differenceInCalendarWeeks, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { toLocalDateStr } from '@/lib/dateUtils';
import { formatMinutes, personalRecords, workoutDate, workoutStats } from '@/sport/hevy';
import {
  dayStates, flame, mondayOf, pendingMatches, weekDates, weekSessions, type Session,
} from '@/sport/plan';
import { sportMeta } from '@/sport/icons';
import { tileById, type GlanceCtx } from '@/sport/glance';
import { useHaptics } from '@/hooks/useHaptics';
import { WeekStrip } from '@/components/agenda/WeekStrip';
import { HevyCard } from '@/components/settings/HevyCard';
import { GarminCard } from '@/components/settings/GarminCard';
import { SessionSheet } from './SessionSheet';
import { PlanSheet } from './PlanSheet';
import { MatchDialog } from './MatchDialog';
import { GlanceEditor } from './GlanceEditor';
import { planSession } from './sportActions';

const GREEN = '#30D158';
const RED = '#F27979';
const FLAME = '#FF9F0A';

const shortDay = (d: string) => format(parseISO(d), 'EEE d MMM', { locale: fr });

function SessionRow({ s, accent, onOpen }: { s: Session; accent: string; onOpen: () => void }) {
  const meta = sportMeta(s.type);
  const w = s.workout;
  const task = s.task;
  const replanned = s.state === 'missed' && task?.sportFor === s.plannedDate && !!task?.date && task.date !== s.plannedDate;

  let title: string;
  let info: ReactNode;
  let minutes: number;
  if (w) {
    title = w.title || meta.title;
    const km = w.garmin?.distance ? ` · ${(w.garmin.distance / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km` : '';
    info = `${shortDay(workoutDate(w))} · ${format(parseISO(w.start_time), 'HH:mm')}${km}`;
    minutes = workoutStats(w).minutes;
  } else {
    title = task?.title ?? meta.title;
    minutes = task?.durationMinutes ?? 60;
    const when = task?.date && task.date !== s.plannedDate
      ? `prévu le ${shortDay(task.date)}${task.startTime ? ` à ${task.startTime}` : ''}`
      : task?.startTime ? `prévu à ${task.startTime}` : task ? 'prévu ce jour' : 'à planifier';
    info = s.state === 'missed'
      ? <>{shortDay(s.plannedDate!)} · {replanned
          ? `replanifié pour le ${shortDay(task!.date!)}${task!.startTime ? ` à ${task!.startTime}` : ''}`
          : <span style={{ color: RED, fontWeight: 600 }}>Replanifier</span>}</>
      : `${shortDay(s.plannedDate!)} · ${when}`;
  }

  const icon = s.state === 'done'
    ? { bg: `${GREEN}2E`, el: <Check size={20} strokeWidth={3} color={GREEN} /> }
    : s.state === 'missed'
    ? { bg: `${RED}2E`, el: <X size={20} strokeWidth={3} color={RED} /> }
    : { bg: `${accent}26`, el: <meta.Icon size={20} color={accent} /> };

  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl p-4 text-left"
      style={{ backgroundColor: 'var(--bg-card)' }}>
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: icon.bg }}>
        {icon.el}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs first-letter:uppercase" style={{ color: 'var(--text-secondary)' }}>{info}</p>
      </div>
      <span className="flex-shrink-0 text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
        {formatMinutes(minutes)}
      </span>
    </button>
  );
}

export function SportScreen() {
  const { tasks, settings } = useAppStore(useShallow(s => ({ tasks: s.tasks, settings: s.settings })));
  const { workouts, health, syncing, pull, connected, plan, updatePlan, focusDate, setFocusDate } = useSportStore(useShallow(s => ({
    workouts: s.workouts, health: s.health, syncing: s.syncing, pull: s.pull, connected: s.connected || s.garminConnected,
    plan: s.plan, updatePlan: s.updatePlan, focusDate: s.focusDate, setFocusDate: s.setFocusDate,
  })));
  const { vibrateLight } = useHaptics();
  const accent = settings.accentColor;
  const code = settings.syncCode;
  const today = toLocalDateStr();

  const [weekOffset, setWeekOffset] = useState(0);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [showRecords, setShowRecords] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const weekStart = mondayOf(addWeeks(new Date(), weekOffset));
  const dates = weekDates(weekStart);
  const dKey = dates.join();
  const states = useMemo(() => dayStates(plan, workouts, dates, today), [plan, workouts, dKey, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const sessions = useMemo(() => weekSessions(plan, workouts, tasks, dates, today), [plan, workouts, tasks, dKey, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const weekWorkouts = workouts.filter(w => dates.includes(workoutDate(w)));
  const plannedCount = sessions.filter(s => s.kind === 'planned').length;
  const records = useMemo(() => personalRecords(workouts).slice(0, 8), [workouts]);
  const fl = useMemo(() => flame(workouts, today), [workouts, today]);
  const { auto, question } = useMemo(() => pendingMatches(plan, workouts, tasks, today), [plan, workouts, tasks, today]);

  // Rattachements évidents (séance replanifiée ce jour-là) : enregistrés sans rien demander
  useEffect(() => {
    if (Object.keys(auto).length) updatePlan({ matches: { ...plan.matches, ...auto } }, code);
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrivée depuis l'Agenda : on ouvre la séance demandée
  useEffect(() => {
    if (!focusDate) return;
    setWeekOffset(differenceInCalendarWeeks(parseISO(focusDate), new Date(), { weekStartsOn: 1 }));
    const list = weekSessions(plan, workouts, tasks, weekDates(mondayOf(parseISO(focusDate))), today);
    const s = list.find(x => x.plannedDate === focusDate) ?? list.find(x => x.workout && workoutDate(x.workout) === focusDate);
    if (s) setOpenKey(s.key);
    setFocusDate(null);
  }, [focusDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const openSession = sessions.find(s => s.key === openKey) ?? null;
  // Régularité : séances faites / séances prévues (passées) sur les 4 dernières semaines
  const regularity = useMemo(() => {
    let done = 0, due = 0;
    for (let i = 0; i < 4; i++) {
      const ds = weekDates(mondayOf(addWeeks(new Date(), -i)));
      for (const s of weekSessions(plan, workouts, tasks, ds, today)) {
        if (s.kind !== 'planned' || s.state === 'todo') continue;
        due++;
        if (s.state === 'done') done++;
      }
    }
    return due ? done / due : null;
  }, [plan, workouts, tasks, today]);
  const ctx: GlanceCtx = { week: weekWorkouts, all: workouts, plannedCount, today, dates, health, regularity };
  const totals = weekWorkouts.reduce((a, w) => {
    const s = workoutStats(w); a.min += s.minutes; a.sets += s.sets; a.km += s.km; return a;
  }, { min: 0, sets: 0, km: 0 });

  const weekLabel = weekOffset === 0 ? 'Cette semaine' : weekOffset === -1 ? 'La semaine dernière'
    : weekOffset === 1 ? 'La semaine prochaine' : `Semaine du ${format(weekStart, 'd MMM', { locale: fr })}`;

  const answer = (yes: boolean) => {
    if (!question) return;
    vibrateLight();
    updatePlan({ matches: { ...plan.matches, [question.workout.id]: yes ? question.target : null } }, code);
  };

  const header = (
    <div className="flex min-w-0 flex-col items-start justify-center min-h-[44px]">
      {connected && <span className="text-[13px] font-semibold" style={{ color: accent }}>{weekLabel}</span>}
      <span className="text-[24px] font-bold leading-tight tracking-tight" style={{ color: 'var(--text-primary)' }}>Sport</span>
    </div>
  );

  if (!connected) {
    return (
      <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
        <div className="flex-shrink-0 px-4 pt-safe pb-1"><div className="mb-2">{header}</div></div>
        <div className="flex-1 overflow-y-auto scroll-touch px-4 pb-32 space-y-3">
          <HevyCard onStatus={setNotice} />
          <GarminCard onStatus={setNotice} />
          {notice && <p className="px-2 text-xs" style={{ color: 'var(--text-secondary)' }}>{notice}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      {/* En-tête : même place et même taille que la date de l'Agenda */}
      <div className="flex-shrink-0 px-4 pt-safe pb-1">
        <div className="flex items-center justify-between mb-2">
          {header}
          <div className="flex items-center gap-2">
            <div className="flex h-9 items-center gap-1 rounded-full px-3"
              aria-label={`Flamme : ${fl.count} semaine${fl.count > 1 ? 's' : ''}`}
              style={{ backgroundColor: 'var(--bg-secondary)' }}>
              <Flame size={17} color={fl.lit ? FLAME : 'var(--text-secondary)'} fill={fl.lit ? FLAME : 'none'} />
              <span className="text-[15px] font-bold tabular-nums" style={{ color: fl.lit ? FLAME : 'var(--text-secondary)' }}>{fl.count}</span>
            </div>
            <button type="button" aria-label="Actualiser depuis Hevy" disabled={syncing || !code}
              onClick={() => code && void pull(code)}
              className="flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-60"
              style={{ backgroundColor: 'var(--bg-secondary)' }}>
              <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} style={{ color: 'var(--text-primary)' }} />
            </button>
          </div>
        </div>

        <WeekStrip sport={{
          weekOffset,
          onWeekOffsetChange: o => { vibrateLight(); setWeekOffset(o); },
          states,
          onPress: () => { vibrateLight(); setPlanOpen(true); },
        }} />
      </div>

      <div className="flex-1 overflow-y-auto scroll-touch px-4 pt-2 pb-32 space-y-4">
        {/* Coup d'œil */}
        <div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Séances', value: plannedCount ? `${weekWorkouts.length}/${plannedCount}` : String(weekWorkouts.length) },
              { label: 'Durée', value: formatMinutes(totals.min) },
              totals.km ? { label: 'Distance', value: `${(Math.round(totals.km * 10) / 10).toLocaleString('fr-FR')} km` } : { label: 'Séries', value: String(totals.sets) },
            ].map(t => (
              <div key={t.label} className="rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-card)' }}>
                <p className="text-[11px] uppercase font-semibold" style={{ color: 'var(--text-secondary)' }}>{t.label}</p>
                <p className="text-xl font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>{t.value}</p>
              </div>
            ))}
          </div>
          {moreOpen && (
            <div className="mt-2 space-y-2">
              {plan.glance.some(id => tileById(id)) && (
                <div className="grid grid-cols-3 gap-2">
                  {plan.glance.map(id => tileById(id)).filter(t => !!t).map(t => (
                    <div key={t.id} className="rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-card)' }}>
                      <p className="text-[11px] uppercase font-semibold" style={{ color: 'var(--text-secondary)' }}>{t.label}</p>
                      <p className="text-lg font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>{t.value(ctx)}</p>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" onClick={() => setEditorOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold"
                style={{ backgroundColor: 'var(--bg-card)', color: accent }}>
                <Pencil size={15} /> Modifier
              </button>
            </div>
          )}
          <button type="button" onClick={() => { vibrateLight(); setMoreOpen(v => !v); }}
            className="mx-auto mt-1.5 flex items-center gap-1 px-3 py-1 text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}>
            {moreOpen ? 'Voir moins' : 'Voir plus'}
            <ChevronDown size={14} className="transition-transform" style={{ transform: moreOpen ? 'rotate(180deg)' : 'none' }} />
          </button>
        </div>

        {/* Séances */}
        <div className="space-y-2">
          {sessions.length ? sessions.map(s => (
            <SessionRow key={s.key} s={s} accent={accent}
              onOpen={() => { vibrateLight(); if (s.state === 'missed') planSession(s); else setOpenKey(s.key); }} />
          )) : (
            <button type="button" onClick={() => setPlanOpen(true)} className="w-full rounded-2xl p-4 text-left text-sm"
              style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
              {Object.keys(plan.days).length ? 'Aucune séance cette semaine.' : "Touche la barre des jours pour choisir tes jours d'entraînement."}
            </button>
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

      <SessionSheet session={openSession} onClose={() => setOpenKey(null)} />
      <PlanSheet open={planOpen} onClose={() => setPlanOpen(false)} />
      <GlanceEditor open={editorOpen} onClose={() => setEditorOpen(false)} ctx={ctx} />
      <MatchDialog question={planOpen || openKey || editorOpen ? null : question} onAnswer={answer} />
    </div>
  );
}
