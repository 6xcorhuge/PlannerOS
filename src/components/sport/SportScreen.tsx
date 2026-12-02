// Onglet Sport : même en-tête et même bandeau que l'Agenda, puis le coup d'œil de la semaine,
// les séances (prévues, faites, manquées, regroupées) et les statistiques par exercice.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Check, ChevronDown, Flame, Pencil, RefreshCw, X } from 'lucide-react';
import { addWeeks, differenceInCalendarWeeks, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { generateId, toLocalDateStr } from '@/lib/dateUtils';
import { formatMinutes, workoutDate, workoutStats, type HevyWorkout } from '@/sport/hevy';
import {
  dayStates, flame, inferType, isPlannedDate, mondayOf, pendingMatches, taskForPlanned, weekDates, weekSessions, type Session,
  type WorkoutGroup,
} from '@/sport/plan';
import { sportMeta } from '@/sport/icons';
import { GROUPS, tileById, type GlanceCtx } from '@/sport/glance';
import { groupKey, groupSuggestions, type GroupSuggestion } from '@/sport/groups';
import { useUnits } from '@/sport/useUnits';
import { validateActivities } from '@/sport/actions';
import type { SportMessage } from '@/sport/useSportStore';
import { buildExercises } from '@/sport/progress';
import { useHaptics } from '@/hooks/useHaptics';
import { WeekStrip } from '@/components/agenda/WeekStrip';
import { HevyCard } from '@/components/settings/HevyCard';
import { GarminCard } from '@/components/settings/GarminCard';
import { SessionSheet } from './SessionSheet';
import { PlanSheet } from './PlanSheet';
import { MatchDialog } from './MatchDialog';
import { GlanceEditor } from './GlanceEditor';
import { GlanceTileView } from './GlanceTile';
import { NotificationsSheet } from './NotificationsSheet';
import { ExerciseStats } from './ExerciseStats';
import { SyncSheet } from './SyncSheet';
import { SwipeToGroupRow } from './SwipeToGroupRow';
import { BottomSheet } from './BottomSheet';
import { planSession } from './sportActions';
import { FlameCalendar } from './FlameCalendar';
import { FlameCelebration } from './FlameCelebration';
import { PendingSheet } from './PendingSheet';

const GREEN = '#30D158';
const RED = '#F27979';
const FLAME = '#FF9F0A';
/** Durée commune (s) : cartes et séances suivantes bougent ensemble */
const GROUP_ANIM = 0.28;

const shortDay = (d: string) => format(parseISO(d), 'EEE d MMM', { locale: fr });
const km = (w: HevyWorkout) => (w.garmin?.distance ? ` · ${(w.garmin.distance / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km` : '');

/** Activité faite : carte teintée de vert, icône du sport */
function DoneRow({ w, onOpen, selected }: { w: HevyWorkout; onOpen?: () => void; selected?: boolean }) {
  const meta = sportMeta(inferType(w));
  const Tag = onOpen ? 'button' : 'div';
  return (
    <Tag {...(onOpen ? { type: 'button' as const, onClick: onOpen } : {})} className="flex w-full items-center gap-3 rounded-2xl p-4 text-left"
      style={{ backgroundColor: `color-mix(in srgb, ${GREEN} 14%, var(--bg-card))` }}>
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${GREEN}2E` }}>
        <meta.Icon size={20} color={GREEN} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{w.title || meta.title}</p>
        <p className="mt-0.5 truncate text-xs first-letter:uppercase" style={{ color: 'var(--text-secondary)' }}>
          {shortDay(workoutDate(w))} · {format(parseISO(w.start_time), 'HH:mm')}{km(w)}
        </p>
      </div>
      <span className="flex-shrink-0 text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
        {formatMinutes(workoutStats(w).minutes)}
      </span>
      {selected !== undefined && (
        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full"
          style={{ backgroundColor: selected ? GREEN : 'transparent', boxShadow: selected ? 'none' : 'inset 0 0 0 2px var(--text-secondary)' }}>
          {selected && <Check size={15} strokeWidth={3.5} color="#FFFFFF" />}
        </span>
      )}
    </Tag>
  );
}

/** Activité reçue pas encore ajoutée : bordure pointillée, badge « En attente » */
function PendingRow({ w, onOpen }: { w: HevyWorkout; onOpen: () => void }) {
  const meta = sportMeta(inferType(w));
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl p-4 text-left"
      style={{ backgroundColor: 'var(--bg-card)', border: `1.5px dashed ${FLAME}99` }}>
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${FLAME}1F` }}>
        <meta.Icon size={20} color={FLAME} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{w.title || meta.title}</p>
        <p className="mt-0.5 truncate text-xs first-letter:uppercase" style={{ color: 'var(--text-secondary)' }}>
          {shortDay(workoutDate(w))} · {format(parseISO(w.start_time), 'HH:mm')}{km(w)}
        </p>
      </div>
      <span className="flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: `${FLAME}26`, color: FLAME }}>
        En attente
      </span>
    </button>
  );
}

/** Séance regroupée : coche, temps total, activités empilées derrière ; un toucher les déroule */
function GroupRow({ w, onOpenMember, onUngroup }: { w: HevyWorkout; onOpenMember: (m: HevyWorkout) => void; onUngroup: () => void }) {
  const [open, setOpen] = useState(false);
  const { vibrateLight } = useHaptics();
  const members = w.members ?? [];
  return (
    <div>
      <div className="relative isolate" style={{ marginBottom: open ? 0 : Math.min(members.length - 1, 2) * 6 }}>
        {/* Cartes empilées derrière */}
        {!open && members.slice(1, 3).map((_, i) => (
          <div key={i} className="absolute inset-x-0 h-full rounded-2xl" style={{
            top: (i + 1) * 6, transform: `scale(${1 - (i + 1) * 0.04})`, zIndex: 2 - i,
            backgroundColor: `color-mix(in srgb, ${GREEN} ${9 - i * 3}%, var(--bg-card))`, opacity: 0.95 - i * 0.25,
          }} />
        ))}
        <button type="button" onClick={() => { vibrateLight(); setOpen(o => !o); }}
          className="relative z-10 flex w-full items-center gap-3 rounded-2xl p-4 text-left"
          style={{ backgroundColor: `color-mix(in srgb, ${GREEN} 14%, var(--bg-card))` }}>
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${GREEN}2E` }}>
            <Check size={20} strokeWidth={3} color={GREEN} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{w.title}</p>
            <p className="mt-0.5 truncate text-xs first-letter:uppercase" style={{ color: 'var(--text-secondary)' }}>
              {shortDay(workoutDate(w))} · {format(parseISO(w.start_time), 'HH:mm')} · {members.length} activités
            </p>
          </div>
          <span className="flex-shrink-0 text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {formatMinutes(workoutStats(w).minutes)}
          </span>
        </button>
      </div>
      {/* Le bloc s'ouvre et se referme en hauteur en même temps que les cartes glissent :
          les séances en dessous suivent sans attendre la fin de l'animation */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div className="overflow-hidden"
            initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }}
            transition={{ duration: GROUP_ANIM, ease: [0.32, 0.72, 0, 1] }}>
            <div className="space-y-2 pl-4 pt-2">
              {members.map((m, i) => (
                <motion.div key={m.id}
                  initial={{ y: -(i + 1) * 74, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -(i + 1) * 74, opacity: 0 }}
                  transition={{ duration: GROUP_ANIM, ease: [0.32, 0.72, 0, 1] }}>
                  <DoneRow w={m} onOpen={() => onOpenMember(m)} />
                </motion.div>
              ))}
              <button type="button" onClick={onUngroup} className="ml-auto block px-2 py-1 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Dissocier
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Séance prévue, pas encore faite ou manquée */
function PlannedRow({ s, accent, onOpen }: { s: Session; accent: string; onOpen: () => void }) {
  const meta = sportMeta(s.type);
  const task = s.task;
  const replanned = s.state === 'missed' && task?.sportFor === s.plannedDate && !!task?.date && task.date !== s.plannedDate;
  const when = task?.date && task.date !== s.plannedDate
    ? `prévu le ${shortDay(task.date)}${task.startTime ? ` à ${task.startTime}` : ''}`
    : task?.startTime ? `prévu à ${task.startTime}` : task ? 'prévu ce jour' : 'à planifier';
  const info: ReactNode = s.state === 'missed'
    ? <>{shortDay(s.plannedDate!)} · {replanned
        ? `replanifié pour le ${shortDay(task!.date!)}${task!.startTime ? ` à ${task!.startTime}` : ''}`
        : <span style={{ color: RED, fontWeight: 600 }}>Replanifier</span>}</>
    : `${shortDay(s.plannedDate!)} · ${when}`;
  const icon = s.state === 'missed'
    ? { bg: `${RED}2E`, el: <X size={20} strokeWidth={3} color={RED} /> }
    : { bg: `${accent}26`, el: <meta.Icon size={20} color={accent} /> };
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl p-4 text-left"
      style={{ backgroundColor: 'var(--bg-card)' }}>
      <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: icon.bg }}>{icon.el}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{task?.title ?? meta.title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs first-letter:uppercase" style={{ color: 'var(--text-secondary)' }}>{info}</p>
      </div>
      <span className="flex-shrink-0 text-sm font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
        {formatMinutes(task?.durationMinutes ?? 60)}
      </span>
    </button>
  );
}

export function SportScreen() {
  const { tasks, settings } = useAppStore(useShallow(s => ({ tasks: s.tasks, settings: s.settings })));
  const {
    workouts, templates, health, syncing, pull, connected, plan, updatePlan, focusDate, setFocusDate, messages, markRead, clearMessages,
  } = useSportStore(useShallow(s => ({
    workouts: s.workouts, templates: s.templates, health: s.health, syncing: s.syncing, pull: s.pull,
    connected: s.connected || s.garminConnected, plan: s.plan, updatePlan: s.updatePlan, focusDate: s.focusDate,
    setFocusDate: s.setFocusDate, messages: s.messages, markRead: s.markRead, clearMessages: s.clearMessages,
  })));
  const { vibrateLight, vibrateMedium } = useHaptics();
  const accent = settings.accentColor;
  const code = settings.syncCode;
  const today = toLocalDateStr();

  const [weekOffset, setWeekOffset] = useState(0);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [openWorkout, setOpenWorkout] = useState<HevyWorkout | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  // Regroupement manuel : ligne glissée, sélection en cours, nom, annulation d'une dissociation
  const [swipeId, setSwipeId] = useState<string | null>(null);
  const [selecting, setSelecting] = useState<{ anchor: HevyWorkout; ids: string[] } | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ gid: string; group: WorkoutGroup; key: number } | null>(null);
  const [exerciseKey, setExerciseKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pager, setPager] = useState<HevyWorkout[] | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pendingOpen, setPendingOpen] = useState<HevyWorkout | null>(null);
  const celebrating = useSportStore(s => !!s.celebration);
  const openUnit = (w: HevyWorkout, members?: HevyWorkout[]) => { setPager(members ?? null); setOpenWorkout(w); };

  // Une séance regroupée compte pour une seule séance partout (compteur, flamme, ronds des jours).
  // Les activités en attente ne comptent pas encore.
  const { units, pending } = useUnits();
  const weekStart = mondayOf(addWeeks(new Date(), weekOffset));
  const dates = weekDates(weekStart);
  const dKey = dates.join();
  const states = useMemo(() => dayStates(plan, units, dates, today), [plan, units, dKey, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const sessions = useMemo(() => weekSessions(plan, units, tasks, dates, today), [plan, units, tasks, dKey, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const weekWorkouts = workouts.filter(w => dates.includes(workoutDate(w)) && !pending.some(p => p.id === w.id));
  const weekPending = pending.filter(w => dates.includes(workoutDate(w)));
  const plannedCount = sessions.filter(s => s.kind === 'planned').length;
  const sessionsDone = sessions.filter(s => s.state === 'done').length;
  const fl = useMemo(() => flame(plan, units, today), [plan, units, today]);
  const { auto, question } = useMemo(() => pendingMatches(plan, units, tasks, today), [plan, units, tasks, today]);
  const suggestions = useMemo(() => groupSuggestions(workouts, plan.groups, plan.groupNo, today), [workouts, plan.groups, plan.groupNo, today]);
  const exercises = useMemo(() => buildExercises(workouts, templates), [workouts, templates]);
  const unread = messages.filter(m => !m.read).length;
  const badge = suggestions.length + unread;

  // Rattachements évidents (séance replanifiée ce jour-là) : enregistrés sans rien demander
  useEffect(() => {
    if (Object.keys(auto).length) updatePlan({ matches: { ...plan.matches, ...auto } }, code);
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrivée depuis l'Agenda : on ouvre la séance demandée
  useEffect(() => {
    if (!focusDate) return;
    setWeekOffset(differenceInCalendarWeeks(parseISO(focusDate), new Date(), { weekStartsOn: 1 }));
    const list = weekSessions(plan, units, tasks, weekDates(mondayOf(parseISO(focusDate))), today);
    const s = list.find(x => x.plannedDate === focusDate) ?? list.find(x => x.workout && workoutDate(x.workout) === focusDate);
    if (s?.workout?.members) openUnit(s.workout.members[0], s.workout.members);
    else if (s) setOpenKey(s.key);
    setFocusDate(null);
  }, [focusDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const openSession = sessions.find(s => s.key === openKey) ?? null;
  // Régularité : séances faites / séances prévues (passées) sur les 4 dernières semaines
  const regularity = useMemo(() => {
    let done = 0, due = 0;
    for (let i = 0; i < 4; i++) {
      const ds = weekDates(mondayOf(addWeeks(new Date(), -i)));
      for (const s of weekSessions(plan, units, tasks, ds, today)) {
        if (s.kind !== 'planned' || s.state === 'todo') continue;
        due++;
        if (s.state === 'done') done++;
      }
    }
    return due ? done / due : null;
  }, [plan, units, tasks, today]);
  const ctx: GlanceCtx = { week: weekWorkouts, all: workouts, sessionsDone, plannedCount, unitsAll: units, today, dates, health, regularity, plan };

  const weekLabel = weekOffset === 0 ? 'Cette semaine' : weekOffset === -1 ? 'La semaine dernière'
    : weekOffset === 1 ? 'La semaine prochaine' : `Semaine du ${format(weekStart, 'd MMM', { locale: fr })}`;

  const answer = (yes: boolean) => {
    if (!question) return;
    vibrateLight();
    if (question.bonus) {
      // Dimanche : utiliser une séance en plus pour compléter le puzzle
      updatePlan({
        bonusAsked: [...new Set([...(plan.bonusAsked ?? []), question.week!])],
        ...(yes ? { matches: { ...plan.matches, [question.workout.id]: question.target } } : {}),
      }, code);
      if (yes) useSportStore.getState().celebrate({ unitIds: [question.workout.id], at: Date.now() });
      return;
    }
    updatePlan({ matches: { ...plan.matches, [question.workout.id]: yes ? question.target : null } }, code);
  };
  const openMessage = (m: SportMessage) => {
    if (m.kind === 'pending') {
      const w = workouts.find(x => x.id === m.workoutId);
      if (w && pending.some(p => p.id === w.id)) { setNotifOpen(false); setPendingOpen(w); }
      else if (w) { setNotifOpen(false); openUnit(w); }
      return;
    }
    if (m.kind === 'ai') return;
    setNotifOpen(false);
    setExerciseKey(m.exerciseKey);
  };

  // Titre proposé pour un regroupement : celui de la séance prévue ce jour-là
  const defaultTitle = (s: GroupSuggestion) => {
    const d = workoutDate(s.members[0]);
    if (isPlannedDate(plan, d)) return taskForPlanned(tasks, d)?.title ?? sportMeta(plan.days[String(parseISO(d).getDay())]).title;
    return s.members.find(m => !m.garmin)?.title ?? s.members[0].title;
  };
  const acceptGroup = (s: GroupSuggestion, title: string) => {
    vibrateMedium();
    const id = generateId();
    updatePlan({ groups: { ...(plan.groups ?? {}), [id]: { title, members: s.members.map(m => m.id), createdAt: Date.now() } } }, code);
  };
  const refuseGroups = (keys: string[]) => {
    vibrateLight();
    updatePlan({ groupNo: [...new Set([...(plan.groupNo ?? []), ...keys])] }, code);
  };
  const ungroup = (unitId: string) => {
    const gid = unitId.replace(/^grp-/, '');
    const g = plan.groups?.[gid];
    if (!g) return;
    const groups = { ...(plan.groups ?? {}) };
    delete groups[gid];
    updatePlan({ groups, groupNo: [...new Set([...(plan.groupNo ?? []), groupKey(g.members)])] }, code);
    setUndo({ gid, group: g, key: Date.now() });
  };
  const undoUngroup = () => {
    if (!undo) return;
    vibrateLight();
    const key = groupKey(undo.group.members);
    updatePlan({ groups: { ...(plan.groups ?? {}), [undo.gid]: undo.group }, groupNo: (plan.groupNo ?? []).filter(k => k !== key) }, code);
    setUndo(null);
  };
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), 5000);
    return () => window.clearTimeout(t);
  }, [undo]);

  // Activités qu'on peut regrouper avec celle de départ : même jour, ou à moins de 3 h (séance à cheval sur minuit)
  const canJoin = (w: HevyWorkout) => {
    if (!selecting || w.members) return false;
    const a = selecting.anchor;
    return workoutDate(w) === workoutDate(a) || Math.abs(Date.parse(w.start_time) - Date.parse(a.start_time)) <= 3 * 3600_000;
  };
  const toggleSelect = (w: HevyWorkout) => {
    if (!selecting || !canJoin(w)) return;
    vibrateLight();
    const ids = selecting.ids.includes(w.id) ? selecting.ids.filter(i => i !== w.id) : [...selecting.ids, w.id];
    setSelecting({ ...selecting, ids });
  };
  const selectedWorkouts = selecting ? workouts.filter(w => selecting.ids.includes(w.id)).sort((a, b) => a.start_time.localeCompare(b.start_time)) : [];
  const confirmGroup = (title: string) => {
    if (selectedWorkouts.length < 2) return;
    acceptGroup({ key: groupKey(selectedWorkouts.map(w => w.id)), members: selectedWorkouts }, title);
    setSelecting(null);
    setNaming(null);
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

  const glance = plan.glance.filter(id => tileById(id));
  const top = glance.slice(0, 3);
  // « Voir plus » : rangé par catégorie
  const more = GROUPS.map(g => ({ g, ids: glance.slice(3).filter(id => tileById(id)!.group === g.id) })).filter(x => x.ids.length);

  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--bg-app)' }}>
      {/* En-tête : même place et même taille que la date de l'Agenda */}
      <div className="flex-shrink-0 px-4 pt-safe pb-1">
        <div className="flex items-center justify-between mb-2">
          {header}
          <div className="flex items-center gap-2">
            <button type="button" className="flex h-9 items-center gap-1 rounded-full px-3"
              aria-label={`Flamme : ${fl.count} semaine${fl.count > 1 ? 's' : ''}`}
              onClick={() => { vibrateLight(); setCalendarOpen(true); }}
              style={{ backgroundColor: 'var(--bg-secondary)' }}>
              <Flame size={17} color={fl.lit ? FLAME : 'var(--text-secondary)'} fill={fl.lit ? FLAME : 'none'} />
              <span className="text-[15px] font-bold tabular-nums" style={{ color: fl.lit ? FLAME : 'var(--text-secondary)' }}>{fl.count}</span>
            </button>
            <button type="button" aria-label="Notifications" onClick={() => { vibrateLight(); setNotifOpen(true); }}
              className="relative flex h-9 w-9 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--bg-secondary)' }}>
              <Bell size={16} style={{ color: 'var(--text-primary)' }} />
              {badge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold text-white"
                  style={{ backgroundColor: RED }}>{badge}</span>
              )}
            </button>
            <button type="button" aria-label="Synchronisation"
              onClick={() => { vibrateLight(); setSyncOpen(true); if (code && !syncing) void pull(code); }}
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
          planned: Object.fromEntries(dates.map(d => [d, isPlannedDate(plan, d)])),
          onPress: () => { vibrateLight(); setPlanOpen(true); },
        }} />
      </div>

      <div className="flex-1 overflow-y-auto scroll-touch px-4 pt-2 pb-32 space-y-4">
        {/* Coup d'œil */}
        <div>
          <div className="grid grid-cols-3 gap-2">
            {top.map(id => <GlanceTileView key={id} id={id} ctx={ctx} />)}
          </div>
          {moreOpen && (
            <div className="mt-3 space-y-3">
              {more.map(({ g, ids }) => (
                <div key={g.id}>
                  <p className="flex items-center gap-1.5 px-1 pb-1.5 text-[11px] font-semibold uppercase" style={{ color: g.color }}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: g.color }} />{g.label}
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {ids.map(id => <GlanceTileView key={id} id={id} ctx={ctx} />)}
                  </div>
                </div>
              ))}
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
          {!selecting && weekPending.map(w => (
            <PendingRow key={w.id} w={w} onOpen={() => { vibrateLight(); setPendingOpen(w); }} />
          ))}
          {sessions.length ? sessions.map(s => {
            const w = s.workout;
            if (selecting) {
              // Mode sélection : seules les activités du même moment restent actives
              const ok = !!w && canJoin(w);
              return (
                <div key={s.key} style={{ opacity: ok ? 1 : 0.35, pointerEvents: ok ? 'auto' : 'none', transition: 'opacity .2s' }}>
                  {w && !w.members ? <DoneRow w={w} onOpen={() => toggleSelect(w)} selected={selecting.ids.includes(w.id)} />
                    : w ? <GroupRow w={w} onOpenMember={() => undefined} onUngroup={() => undefined} />
                    : <PlannedRow s={s} accent={accent} onOpen={() => undefined} />}
                </div>
              );
            }
            if (w?.members) return <GroupRow key={s.key} w={w} onOpenMember={m => openUnit(m, w.members)} onUngroup={() => ungroup(w.id)} />;
            if (w) return (
              <SwipeToGroupRow key={s.key} id={w.id} openId={swipeId} setOpenId={setSwipeId} color={accent}
                onTrigger={() => { vibrateMedium(); setSelecting({ anchor: w, ids: [w.id] }); }}
                onTap={() => { vibrateLight(); openUnit(w); }}>
                <DoneRow w={w} />
              </SwipeToGroupRow>
            );
            return (
              <PlannedRow key={s.key} s={s} accent={accent}
                onOpen={() => { vibrateLight(); if (s.state === 'missed') planSession(s); else setOpenKey(s.key); }} />
            );
          }) : (
            <button type="button" onClick={() => setPlanOpen(true)} className="w-full rounded-2xl p-4 text-left text-sm"
              style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-secondary)' }}>
              {Object.keys(plan.days).length ? 'Aucune séance cette semaine.' : "Touche la barre des jours pour choisir tes jours d'entraînement."}
            </button>
          )}
        </div>

        <ExerciseStats exercises={exercises} openKey={exerciseKey} onOpen={setExerciseKey} />
      </div>

      <SessionSheet session={openWorkout ? null : openSession} workout={openWorkout} pager={pager}
        onClose={() => { setOpenKey(null); setOpenWorkout(null); setPager(null); }}
        onExercise={key => { vibrateLight(); setExerciseKey(key); }} />
      <FlameCalendar open={calendarOpen} onClose={() => setCalendarOpen(false)}
        onOpenWorkout={(w, members) => openUnit(w, members)}
        onOpenSession={s => {
          if (!s.plannedDate) return;
          setWeekOffset(differenceInCalendarWeeks(parseISO(s.plannedDate), new Date(), { weekStartsOn: 1 }));
          if (s.state === 'missed') planSession(s); else setOpenKey(s.key);
        }} />
      <PendingSheet workout={pendingOpen} onClose={() => setPendingOpen(null)}
        onView={w => { setPendingOpen(null); openUnit(w); }} />
      <FlameCelebration />
      <PlanSheet open={planOpen} onClose={() => setPlanOpen(false)} />
      <GlanceEditor open={editorOpen} onClose={() => setEditorOpen(false)} ctx={ctx} />
      <NotificationsSheet open={notifOpen} onClose={() => setNotifOpen(false)}
        suggestions={suggestions} defaultTitle={defaultTitle} onAccept={acceptGroup} onRefuse={refuseGroups}
        messages={messages} onClearMessages={clearMessages}
        onOpenMessage={openMessage}
        onTab={t => { if (t === 'messages') markRead(); }} />
      <SyncSheet open={syncOpen} onClose={() => setSyncOpen(false)} />

      {/* Barre de sélection pour regrouper */}
      <AnimatePresence>
        {selecting && (
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            className="fixed left-4 right-4 z-[45] mx-auto flex max-w-md items-center gap-2 rounded-2xl p-2 shadow-xl"
            style={{ bottom: 'calc(env(safe-area-inset-bottom) + 100px)', backgroundColor: '#2C2C2E' }}>
            <button type="button" onClick={() => setSelecting(null)} className="flex-1 rounded-xl py-3 text-sm font-semibold text-white">
              Annuler
            </button>
            <button type="button" disabled={selecting.ids.length < 2}
              onClick={() => setNaming(defaultTitle({ key: '', members: selectedWorkouts }))}
              className="flex-1 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-40" style={{ backgroundColor: accent }}>
              Regrouper ({selecting.ids.length})
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <BottomSheet open={naming !== null} onClose={() => setNaming(null)} height="50dvh" z={60}
        header={<h2 className="px-5 pb-2 text-[20px] font-bold" style={{ color: 'var(--text-primary)' }}>Nom de la séance</h2>}>
        <form className="space-y-2 px-5 pb-8" onSubmit={e => { e.preventDefault(); if (naming?.trim()) confirmGroup(naming.trim()); }}>
          <input value={naming ?? ''} onChange={e => setNaming(e.target.value)} autoFocus
            className="w-full rounded-xl px-3 py-3 text-sm outline-none" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
          <button type="submit" disabled={!naming?.trim()} className="w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: accent }}>
            Regrouper {selectedWorkouts.length} activités
          </button>
        </form>
      </BottomSheet>

      {/* Annuler une dissociation (5 s) */}
      <AnimatePresence>
        {undo && !selecting && (
          <motion.div key={undo.key} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            className="fixed left-4 right-4 z-[45] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-xl"
            style={{ bottom: 'calc(env(safe-area-inset-bottom) + 104px)', backgroundColor: '#2C2C2E' }} role="status">
            <span className="text-sm text-white">Activités dissociées</span>
            <button type="button" onClick={undoUngroup} className="text-sm font-bold" style={{ color: accent }}>Annuler</button>
          </motion.div>
        )}
      </AnimatePresence>
      <MatchDialog question={planOpen || openKey || openWorkout || editorOpen || notifOpen || syncOpen || selecting || calendarOpen || pendingOpen || celebrating ? null : question} onAnswer={answer} />
    </div>
  );
}
