// Tuiles « coup d'œil » de l'onglet Sport : catalogue (30 au maximum), rangé par thème.
import { addDays, parseISO } from 'date-fns';
import { toLocalDateStr } from '@/lib/dateUtils';
import { formatMinutes, workoutDate, workoutStats, type HealthDay, type HevyWorkout } from './hevy';
import { flameRecord } from './plan';

export interface GlanceCtx {
  week: HevyWorkout[];
  all: HevyWorkout[];
  plannedCount: number;
  today: string;
  /** Jours de la semaine affichée */
  dates: string[];
  health: Record<string, HealthDay>;
  /** Séances faites / prévues sur les 4 dernières semaines (null sans planning) */
  regularity: number | null;
}
export type GlanceGroup = 'Entraînement' | 'Cardio et course' | 'Santé (Garmin)';
export interface GlanceTile { id: string; label: string; group: GlanceGroup; value: (c: GlanceCtx) => string }

const NONE = '—';
const fr1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('fr-FR');
const sum = (list: HevyWorkout[], f: (s: ReturnType<typeof workoutStats>) => number) =>
  list.reduce((acc, w) => acc + f(workoutStats(w)), 0);
const garminOf = (w: HevyWorkout) => w.garmin ?? w.watch;
const isRun = (w: HevyWorkout) => !!w.garmin && /run|trail|treadmill/.test(w.garmin.type);
const isBike = (w: HevyWorkout) => !!w.garmin && /cycl|bik|ride/.test(w.garmin.type);
const runs = (list: HevyWorkout[]) => list.filter(isRun);
const km = (list: HevyWorkout[]) => list.reduce((a, w) => a + (w.garmin?.distance ?? 0), 0) / 1000;

/** Moyenne d'une donnée santé sur les jours passés de la semaine affichée */
function healthAvg(c: GlanceCtx, f: (h: HealthDay) => number | undefined) {
  const vals = c.dates.filter(d => d <= c.today).map(d => c.health[d] && f(c.health[d])).filter((v): v is number => typeof v === 'number');
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
/** Dernière valeur connue (poids, VO2 max…) */
function healthLast(c: GlanceCtx, f: (h: HealthDay) => number | undefined) {
  const d = Object.keys(c.health).sort().reverse().find(k => k <= c.today && typeof f(c.health[k]) === 'number');
  return d ? f(c.health[d])! : null;
}
const hm = (sec: number) => `${Math.floor(sec / 3600)} h ${String(Math.round((sec % 3600) / 60)).padStart(2, '0')}`;

export const GLANCE_TILES: GlanceTile[] = [
  // ---- Entraînement ----
  { id: 'sets', group: 'Entraînement', label: 'Séries', value: c => String(sum(c.week, s => s.sets)) },
  { id: 'reps', group: 'Entraînement', label: 'Répétitions', value: c => String(sum(c.week, s => s.reps)) },
  { id: 'volume', group: 'Entraînement', label: 'Volume', value: c => `${sum(c.week, s => s.volume).toLocaleString('fr-FR')} kg` },
  { id: 'avgDuration', group: 'Entraînement', label: 'Durée moy.', value: c => c.week.length ? formatMinutes(Math.round(sum(c.week, s => s.minutes) / c.week.length)) : NONE },
  { id: 'activeDays', group: 'Entraînement', label: 'Jours actifs', value: c => `${new Set(c.week.map(workoutDate)).size}/7` },
  { id: 'regularity', group: 'Entraînement', label: 'Régularité', value: c => c.regularity === null ? NONE : `${Math.round(c.regularity * 100)} %` },
  { id: 'month', group: 'Entraînement', label: 'Ce mois', value: c => String(c.all.filter(w => workoutDate(w).startsWith(c.today.slice(0, 7))).length) },
  { id: 'total', group: 'Entraînement', label: 'Total', value: c => String(c.all.length) },
  { id: 'lastSession', group: 'Entraînement', label: 'Dernière', value: c => {
    const last = [...c.all].sort((a, b) => b.start_time.localeCompare(a.start_time))[0];
    if (!last) return NONE;
    const days = Math.round((parseISO(c.today).getTime() - parseISO(workoutDate(last)).getTime()) / 86_400_000);
    return days <= 0 ? 'Auj.' : days === 1 ? 'Hier' : `${days} j`;
  } },
  { id: 'bestFlame', group: 'Entraînement', label: 'Flamme max', value: c => `${flameRecord(c.all)} sem.` },
  { id: 'sessionHr', group: 'Entraînement', label: 'FC séance', value: c => {
    const hr = c.week.map(w => garminOf(w)?.avgHr).filter((v): v is number => !!v);
    return hr.length ? `${Math.round(hr.reduce((a, b) => a + b, 0) / hr.length)} bpm` : NONE;
  } },
  { id: 'trainingLoad', group: 'Entraînement', label: 'Charge', value: c => {
    const l = c.week.reduce((a, w) => a + (garminOf(w)?.trainingLoad ?? 0), 0);
    return l ? String(Math.round(l)) : NONE;
  } },
  // ---- Cardio et course ----
  { id: 'runKm', group: 'Cardio et course', label: 'Km courus', value: c => `${fr1(km(runs(c.week)))} km` },
  { id: 'runKmMonth', group: 'Cardio et course', label: 'Km du mois', value: c => `${fr1(km(runs(c.all.filter(w => workoutDate(w).startsWith(c.today.slice(0, 7))))))} km` },
  { id: 'runCount', group: 'Cardio et course', label: 'Sorties', value: c => String(runs(c.week).length) },
  { id: 'runPace', group: 'Cardio et course', label: 'Allure moy.', value: c => {
    const r = runs(c.week);
    const dist = km(r);
    const sec = r.reduce((a, w) => a + (w.garmin?.movingDuration ?? w.garmin?.duration ?? 0), 0);
    if (!dist) return NONE;
    const p = sec / dist;
    return `${Math.floor(p / 60)}:${String(Math.round(p % 60)).padStart(2, '0')}`;
  } },
  { id: 'longestRun', group: 'Cardio et course', label: 'Plus longue', value: c => {
    const m = Math.max(0, ...runs(c.all).map(w => w.garmin?.distance ?? 0));
    return m ? `${fr1(m / 1000)} km` : NONE;
  } },
  { id: 'elevation', group: 'Cardio et course', label: 'Dénivelé +', value: c => `${Math.round(c.week.reduce((a, w) => a + (w.garmin?.elevationGain ?? 0), 0))} m` },
  { id: 'bikeKm', group: 'Cardio et course', label: 'Km à vélo', value: c => `${fr1(km(c.week.filter(isBike)))} km` },
  { id: 'calories', group: 'Cardio et course', label: 'Calories', value: c => {
    const k = c.week.reduce((a, w) => a + (garminOf(w)?.calories ?? 0), 0);
    return k ? `${Math.round(k).toLocaleString('fr-FR')} kcal` : NONE;
  } },
  // ---- Santé (Garmin) ----
  { id: 'sleep', group: 'Santé (Garmin)', label: 'Sommeil moy.', value: c => { const v = healthAvg(c, h => h.sleepSec); return v ? hm(v) : NONE; } },
  { id: 'sleepScore', group: 'Santé (Garmin)', label: 'Score nuit', value: c => { const v = healthAvg(c, h => h.sleepScore); return v ? String(Math.round(v)) : NONE; } },
  { id: 'hrv', group: 'Santé (Garmin)', label: 'VFC (nuit)', value: c => { const v = healthAvg(c, h => h.hrv); return v ? `${Math.round(v)} ms` : NONE; } },
  { id: 'restingHr', group: 'Santé (Garmin)', label: 'FC repos', value: c => { const v = healthAvg(c, h => h.restingHr); return v ? `${Math.round(v)} bpm` : NONE; } },
  { id: 'bodyBattery', group: 'Santé (Garmin)', label: 'Body Battery', value: c => { const v = healthAvg(c, h => h.bodyBattery); return v ? String(Math.round(v)) : NONE; } },
  { id: 'stress', group: 'Santé (Garmin)', label: 'Stress moy.', value: c => { const v = healthAvg(c, h => h.stress); return v ? String(Math.round(v)) : NONE; } },
  { id: 'steps', group: 'Santé (Garmin)', label: 'Pas / jour', value: c => { const v = healthAvg(c, h => h.steps); return v ? Math.round(v).toLocaleString('fr-FR') : NONE; } },
  { id: 'intensityMin', group: 'Santé (Garmin)', label: 'Intensité', value: c => {
    const vals = c.dates.filter(d => d <= c.today).map(d => c.health[d]?.intensityMin ?? 0);
    const t = vals.reduce((a, b) => a + b, 0);
    return t ? `${Math.round(t)} min` : NONE;
  } },
  { id: 'vo2max', group: 'Santé (Garmin)', label: 'VO2 max', value: c => { const v = healthLast(c, h => h.vo2max); return v ? fr1(v) : NONE; } },
  { id: 'weight', group: 'Santé (Garmin)', label: 'Poids', value: c => { const v = healthLast(c, h => h.weightKg); return v ? `${fr1(v)} kg` : NONE; } },
];

export const GLANCE_GROUPS: GlanceGroup[] = ['Entraînement', 'Cardio et course', 'Santé (Garmin)'];
export const tileById = (id: string) => GLANCE_TILES.find(t => t.id === id);

/** Jours d'une plage (utilitaire pour la régularité) */
export const daysBack = (today: string, n: number) =>
  Array.from({ length: n }, (_, i) => toLocalDateStr(addDays(parseISO(today), -i)));
