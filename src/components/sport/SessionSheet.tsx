// Feuille (A) d'une séance : détail façon Hevy si elle est faite, sinon invitation à la planifier.
import { useState } from 'react';
import { CalendarPlus, ExternalLink, FileText } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { formatMinutes, workoutStats, type GarminSummary, type HevySet, type HevyTemplate, type HevyWorkout } from '@/sport/hevy';
import { sportMeta } from '@/sport/icons';
import type { Session } from '@/sport/plan';
import { BottomSheet } from './BottomSheet';
import { openHevy, planSession } from './sportActions';

const MUSCLE_GROUPS: Record<string, string> = {
  biceps: 'Bras', triceps: 'Bras', forearms: 'Bras',
  lats: 'Dos', upper_back: 'Dos', lower_back: 'Dos', traps: 'Dos',
  abdominals: 'Tronc', obliques: 'Tronc',
  chest: 'Pectoraux', shoulders: 'Épaules', neck: 'Épaules',
  quadriceps: 'Jambes', hamstrings: 'Jambes', glutes: 'Jambes', calves: 'Jambes', adductors: 'Jambes', abductors: 'Jambes',
  cardio: 'Cardio', full_body: 'Corps entier',
};

function muscleSplit(w: HevyWorkout, templates: Record<string, HevyTemplate>) {
  const score = new Map<string, number>();
  for (const e of w.exercises) {
    const t = templates[e.exercise_template_id];
    if (!t) continue;
    const n = e.sets.filter(s => s.type !== 'warmup').length;
    const add = (m: string | null, f: number) => {
      if (!m) return;
      const g = MUSCLE_GROUPS[m] ?? 'Autre';
      score.set(g, (score.get(g) ?? 0) + n * f);
    };
    add(t.primary, 1);
    t.secondary.forEach(m => add(m, 0.5));
  }
  const total = [...score.values()].reduce((a, b) => a + b, 0);
  return [...score.entries()].map(([g, v]) => ({ g, pct: total ? Math.round((v / total) * 100) : 0 })).sort((a, b) => b.pct - a.pct);
}

function formatSeconds(sec: number) {
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return m ? `${m}min ${s}s` : `${s}s`;
}

type Column = 'weight' | 'reps' | 'duration' | 'distance';
function columnOf(sets: HevySet[]): Column {
  if (sets.some(s => s.weight_kg !== null && s.reps !== null)) return 'weight';
  if (sets.some(s => s.distance_meters)) return 'distance';
  if (sets.some(s => s.duration_seconds) && !sets.some(s => s.reps)) return 'duration';
  return 'reps';
}
const COLUMN_LABEL: Record<Column, string> = { weight: 'Poids et répétitions', reps: 'Réps', duration: 'Durée', distance: 'Distance' };

function setValue(s: HevySet, col: Column) {
  if (col === 'weight') return `${s.weight_kg ?? 0} kg x ${s.reps ?? 0}`;
  if (col === 'distance') return `${((s.distance_meters ?? 0) / 1000).toFixed(2)} km${s.duration_seconds ? ` · ${formatSeconds(s.duration_seconds)}` : ''}`;
  if (col === 'duration') return formatSeconds(s.duration_seconds ?? 0);
  return String(s.reps ?? 0);
}

const SET_BADGE: Record<string, { label: string; color: string }> = {
  warmup: { label: 'É', color: '#F5A524' },
  dropset: { label: 'D', color: '#A855F7' },
  failure: { label: 'F', color: '#F27979' },
};

const ZONE_COLORS = ['#8E8E93', '#3B82F6', '#30D158', '#FF9F0A', '#F27979'];
const ZONE_NAMES = ['Échauffement', 'Facile', 'Aérobie', 'Seuil', 'Maximum'];

/** Données de la montre : cardio, zones, effet d'entraînement, charge, Body Battery */
function WatchSection({ g, title }: { g: GarminSummary; title?: string }) {
  const cells = [
    g.avgHr ? { l: 'FC moyenne', v: `${Math.round(g.avgHr)} bpm` } : null,
    g.maxHr ? { l: 'FC max', v: `${Math.round(g.maxHr)} bpm` } : null,
    g.calories ? { l: 'Calories', v: `${Math.round(g.calories)} kcal` } : null,
    g.trainingLoad ? { l: 'Charge', v: String(Math.round(g.trainingLoad)) } : null,
    g.bodyBattery ? { l: 'Body Battery', v: `${g.bodyBattery > 0 ? '+' : ''}${Math.round(g.bodyBattery)}` } : null,
    g.intensityMin ? { l: 'Min. intensives', v: String(Math.round(g.intensityMin)) } : null,
    g.aerobicTE ? { l: 'Effet aérobie', v: g.aerobicTE.toFixed(1) } : null,
    g.anaerobicTE ? { l: 'Effet anaérobie', v: g.anaerobicTE.toFixed(1) } : null,
    g.avgRespiration ? { l: 'Respiration', v: `${Math.round(g.avgRespiration)} /min` } : null,
  ].filter((c): c is { l: string; v: string } => !!c);
  const zones = g.hrZones ?? null;
  const zTotal = zones ? zones.reduce((a, b) => a + b, 0) : 0;
  if (!cells.length && !zTotal) return null;
  return (
    <div className="mt-6">
      {title && <h3 className="text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>{title}</h3>}
      {cells.length > 0 && (
        <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-4">
          {cells.map(c => (
            <div key={c.l}>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{c.l}</p>
              <p className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>{c.v}</p>
            </div>
          ))}
        </div>
      )}
      {zTotal > 0 && (
        <div className="mt-5">
          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Zones cardiaques</p>
          <div className="mt-2 space-y-2">
            {zones!.map((z, i) => {
              const pct = Math.round((z / zTotal) * 100);
              return (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-[118px] flex-shrink-0 whitespace-nowrap text-xs" style={{ color: 'var(--text-secondary)' }}>Z{i + 1} · {ZONE_NAMES[i]}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-secondary)' }}>
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: ZONE_COLORS[i] }} />
                  </div>
                  <span className="w-14 text-right text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {Math.round(z / 60)} min
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function WorkoutDetail({ w, accent }: { w: HevyWorkout; accent: string }) {
  const templates = useSportStore(s => s.templates);
  const [allMuscles, setAllMuscles] = useState(false);
  const st = workoutStats(w);
  const split = muscleSplit(w, templates);
  const shownSplit = allMuscles ? split : split.slice(0, 3);

  return (
    <div className="px-5 pb-10">
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        {format(parseISO(w.start_time), "EEEE d MMM yyyy 'à' HH:mm", { locale: fr })}
      </p>
      <h2 className="mt-1 text-[24px] font-bold leading-tight tracking-tight" style={{ color: 'var(--text-primary)' }}>{w.title}</h2>
      {w.description && <p className="mt-2 text-[15px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>{w.description}</p>}

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { l: 'Temps', v: `${st.minutes} min` },
          st.km ? { l: 'Distance', v: `${st.km} km` } : st.volume ? { l: 'Volume', v: `${st.volume.toLocaleString('fr-FR')} kg` } : { l: 'Réps', v: String(st.reps) },
          { l: 'Séries', v: String(st.sets) },
        ].map(x => (
          <div key={x.l}>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{x.l}</p>
            <p className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>{x.v}</p>
          </div>
        ))}
      </div>

      {w.watch && <WatchSection g={w.watch} title="Montre Garmin" />}

      {split.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>Split musculaire</h3>
          <div className="mt-2 space-y-2.5">
            {shownSplit.map(m => (
              <div key={m.g}>
                <p className="text-sm" style={{ color: 'var(--text-primary)' }}>{m.g}</p>
                <div className="mt-1 flex items-center gap-3">
                  <div className="h-2.5 rounded-full" style={{ width: `${Math.max(4, m.pct * 0.8)}%`, backgroundColor: accent }} />
                  <span className="text-sm tabular-nums" style={{ color: 'var(--text-secondary)' }}>{m.pct}%</span>
                </div>
              </div>
            ))}
          </div>
          {split.length > 3 && (
            <button type="button" onClick={() => setAllMuscles(v => !v)} className="mt-2 text-sm font-medium" style={{ color: accent }}>
              {allMuscles ? 'Voir moins' : `Voir ${split.length - 3} de plus`}
            </button>
          )}
        </div>
      )}

      <div className="mt-6 flex items-center justify-between">
        <h3 className="text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>Entraînement</h3>
        <button type="button" onClick={openHevy} className="flex items-center gap-1 text-sm font-medium" style={{ color: accent }}>
          Ouvrir dans Hevy <ExternalLink size={14} />
        </button>
      </div>

      <div className="mt-2 space-y-5">
        {w.exercises.map((e, i) => {
          const col = columnOf(e.sets);
          const prev = w.exercises[i - 1];
          const showSuperset = e.superset_id != null && prev?.superset_id !== e.superset_id;
          let n = 0;
          return (
            <div key={`${e.index}-${e.exercise_template_id}`}>
              {showSuperset && (
                <span className="mb-2 inline-block rounded-md px-2 py-0.5 text-xs font-semibold text-white" style={{ backgroundColor: '#A855F7' }}>
                  Superset
                </span>
              )}
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold"
                  style={{ backgroundColor: 'var(--bg-secondary)', color: accent }}>
                  {e.title.charAt(0).toUpperCase()}
                </div>
                <p className="text-[17px] font-semibold" style={{ color: accent }}>{e.title}</p>
              </div>
              {e.notes && (
                <p className="mt-2 flex items-start gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  <FileText size={15} className="mt-0.5 flex-shrink-0" /> {e.notes}
                </p>
              )}
              <div className="mt-2 flex px-3 py-1.5 text-[11px] font-semibold uppercase" style={{ color: 'var(--text-secondary)' }}>
                <span className="w-12">Série</span><span>{COLUMN_LABEL[col]}</span>
              </div>
              <div className="overflow-hidden rounded-xl">
                {e.sets.map((s, si) => {
                  const badge = SET_BADGE[s.type];
                  if (!badge) n++;
                  return (
                    <div key={si} className="flex px-3 py-2.5 text-[15px]"
                      style={{ backgroundColor: si % 2 ? 'var(--bg-secondary)' : 'transparent', color: 'var(--text-primary)' }}>
                      <span className="w-12 font-semibold" style={{ color: badge?.color ?? 'var(--text-primary)' }}>{badge?.label ?? n}</span>
                      <span className="tabular-nums">{setValue(s, col)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function pace(sec: number, meters: number) {
  if (!meters) return '—';
  const p = sec / (meters / 1000);
  return `${Math.floor(p / 60)}:${String(Math.round(p % 60)).padStart(2, '0')} /km`;
}

/** Activité Garmin : résumé (distance, allure, cardio…) */
function GarminDetail({ w, accent }: { w: HevyWorkout; accent: string }) {
  const g = w.garmin!;
  const km = (g.distance ?? 0) / 1000;
  const moving = g.movingDuration ?? g.duration;
  const isRun = /run|walk|hik|trail/.test(g.type);
  const cells = [
    { l: 'Distance', v: km ? `${km.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} km` : '—' },
    { l: 'Durée', v: formatMinutes(Math.round(g.duration / 60)) },
    isRun ? { l: 'Allure', v: pace(moving, g.distance ?? 0) }
      : { l: 'Vitesse', v: g.avgSpeed ? `${(g.avgSpeed * 3.6).toFixed(1)} km/h` : '—' },
    ...(g.elevationGain ? [{ l: 'Dénivelé +', v: `${Math.round(g.elevationGain)} m` }] : []),
    ...(g.avgCadence ? [{ l: 'Cadence', v: `${Math.round(g.avgCadence)} pas/min` }] : []),
  ];
  return (
    <div className="px-5 pb-10">
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        {format(parseISO(w.start_time), "EEEE d MMM yyyy 'à' HH:mm", { locale: fr })} · Garmin
      </p>
      <h2 className="mt-1 text-[24px] font-bold leading-tight tracking-tight" style={{ color: 'var(--text-primary)' }}>{w.title}</h2>
      {w.description && <p className="mt-2 text-[15px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>{w.description}</p>}
      <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4">
        {cells.map(c => (
          <div key={c.l}>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{c.l}</p>
            <p className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>{c.v}</p>
          </div>
        ))}
      </div>
      <WatchSection g={g} />
      <a href={`https://connect.garmin.com/modern/activity/${w.id.replace(/^g-/, '')}`} target="_blank" rel="noreferrer"
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold"
        style={{ backgroundColor: 'var(--bg-secondary)', color: accent }}>
        Ouvrir dans Garmin Connect <ExternalLink size={16} />
      </a>
    </div>
  );
}

export function SessionSheet({ session, onClose }: { session: Session | null; onClose: () => void }) {
  const accent = useAppStore(s => s.settings.accentColor);
  const meta = sportMeta(session?.type);
  return (
    <BottomSheet open={!!session} onClose={onClose}>
      {session?.workout ? (session.workout.garmin ? <GarminDetail w={session.workout} accent={accent} /> : <WorkoutDetail w={session.workout} accent={accent} />) : session && (
        <div className="px-5 pb-10">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: `${accent}26` }}>
              <meta.Icon size={24} color={accent} />
            </div>
            <div>
              <h2 className="text-[22px] font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                {session.task?.title ?? meta.title}
              </h2>
              <p className="text-sm capitalize" style={{ color: 'var(--text-secondary)' }}>
                {session.plannedDate && format(parseISO(session.plannedDate), 'EEEE d MMMM', { locale: fr })}
              </p>
            </div>
          </div>
          <div className="mt-5 rounded-2xl p-4" style={{ backgroundColor: 'var(--bg-secondary)' }}>
            <p className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>Séance pas encore faite</p>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {session.task?.date && session.task.startTime
                ? `Prévue le ${format(parseISO(session.task.date), 'EEEE d MMMM', { locale: fr })} à ${session.task.startTime}.`
                : "Elle n'a pas encore d'horaire dans l'agenda."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => { onClose(); planSession(session); }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold text-white"
            style={{ backgroundColor: accent }}
          >
            <CalendarPlus size={18} />
            {session.task?.startTime ? 'Modifier la planification' : 'Appuyer pour planifier'}
          </button>
          <button type="button" onClick={openHevy}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold"
            style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
            <ExternalLink size={18} /> Ouvrir Hevy
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
