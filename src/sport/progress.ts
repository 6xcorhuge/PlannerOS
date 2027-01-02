// Statistiques par exercice : historique séance par séance, courbes par semaine/mois/année,
// records et progrès (comparaison avec la séance précédente du même exercice).
import { format, parseISO } from 'date-fns';
import { setVolume, workoutDate, type HevyExercise, type HevyTemplate, type HevyWorkout } from './hevy';

export type ExCategory = 'run' | 'street' | 'gym' | 'bike';
/** loadtime : charge et temps (portés, traîneau) */
export type ExKind = 'reps' | 'weight' | 'duration' | 'loadtime' | 'run' | 'bike';

export const CATEGORY_LABEL: Record<ExCategory, string> = { run: 'Course à pied', street: 'Street workout', gym: 'Salle de sport', bike: 'Vélo' };

export const MUSCLE_GROUPS: Record<string, string> = {
  biceps: 'Bras', triceps: 'Bras', forearms: 'Bras',
  lats: 'Dos', upper_back: 'Dos', lower_back: 'Dos', traps: 'Dos',
  abdominals: 'Tronc', obliques: 'Tronc',
  chest: 'Pectoraux', shoulders: 'Épaules', neck: 'Épaules',
  quadriceps: 'Jambes', hamstrings: 'Jambes', glutes: 'Jambes', calves: 'Jambes', adductors: 'Jambes', abductors: 'Jambes',
  cardio: 'Cardio', full_body: 'Corps entier',
};

export interface Metric {
  id: string;
  label: string;
  /** Nom court (choix de la courbe) */
  short?: string;
  /** Mise en forme d'une valeur */
  fmt: (v: number) => string;
  /** Plus haut = mieux, ou plus bas = mieux (allure) */
  better: 'up' | 'down';
  /** Regroupement par semaine/mois/année */
  agg: 'sum' | 'max' | 'avg' | 'min';
}

/** Un poids garde ses décimales (77,5 kg) ; une assistance est négative */
const kilos = (v: number) => `${v < 0 ? '− ' : ''}${(Math.round(Math.abs(v) * 100) / 100).toLocaleString('fr-FR')} kg`;
const n0 = (v: number) => Math.round(v).toLocaleString('fr-FR');
const km = (v: number) => `${(Math.round(v * 100) / 100).toLocaleString('fr-FR')} km`;
const sec = (v: number) => { const m = Math.floor(v / 60), s = Math.round(v % 60); return m ? `${m} min ${String(s).padStart(2, '0')}` : `${s} s`; };
const pace = (v: number) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')} /km`;
const minutes = (v: number) => (v >= 60 ? `${Math.floor(v / 60)} h ${String(Math.round(v % 60)).padStart(2, '0')}` : `${Math.round(v)} min`);

export const METRICS: Record<ExKind, Metric[]> = {
  reps: [
    { id: 'maxReps', label: 'Réps max en une série', short: 'Réps max', fmt: n0, better: 'up', agg: 'max' },
    { id: 'totalReps', label: 'Réps par séance', fmt: n0, better: 'up', agg: 'max' },
    { id: 'sets', label: 'Séries par séance', fmt: n0, better: 'up', agg: 'max' },
  ],
  weight: [
    { id: 'maxWeight', label: 'Poids max', fmt: kilos, better: 'up', agg: 'max' },
    { id: 'volume', label: 'Volume par séance', short: 'Volume', fmt: v => `${n0(v)} kg`, better: 'up', agg: 'max' },
    { id: 'maxReps', label: 'Réps max en une série', short: 'Réps max', fmt: n0, better: 'up', agg: 'max' },
    { id: 'totalReps', label: 'Réps par séance', fmt: n0, better: 'up', agg: 'max' },
  ],
  duration: [
    { id: 'maxDuration', label: 'Temps max en une série', short: 'Temps max', fmt: sec, better: 'up', agg: 'max' },
    { id: 'totalDuration', label: 'Temps par séance', fmt: sec, better: 'up', agg: 'max' },
  ],
  loadtime: [
    { id: 'maxWeight', label: 'Poids max', fmt: kilos, better: 'up', agg: 'max' },
    { id: 'maxDuration', label: 'Temps max en une série', short: 'Temps max', fmt: sec, better: 'up', agg: 'max' },
    { id: 'totalDuration', label: 'Temps par séance', fmt: sec, better: 'up', agg: 'max' },
  ],
  run: [
    { id: 'distance', label: 'Distance', fmt: km, better: 'up', agg: 'sum' },
    { id: 'pace', label: 'Allure moyenne', fmt: pace, better: 'down', agg: 'avg' },
    { id: 'duration', label: 'Temps de course', fmt: minutes, better: 'up', agg: 'sum' },
    { id: 'avgHr', label: 'FC moyenne', fmt: v => `${n0(v)} bpm`, better: 'down', agg: 'avg' },
    { id: 'load', label: "Charge d'entraînement", fmt: n0, better: 'up', agg: 'sum' },
  ],
  bike: [
    { id: 'distance', label: 'Distance', fmt: km, better: 'up', agg: 'sum' },
    { id: 'speed', label: 'Vitesse moyenne', fmt: v => `${v.toFixed(1)} km/h`, better: 'up', agg: 'avg' },
    { id: 'duration', label: 'Temps', fmt: minutes, better: 'up', agg: 'sum' },
  ],
};

/** Mesure principale d'un type d'exercice (badge de tendance, messages) */
export const MAIN_METRIC: Record<ExKind, string> = { reps: 'totalReps', weight: 'volume', duration: 'totalDuration', loadtime: 'maxWeight', run: 'pace', bike: 'distance' };

export interface ExPoint { date: string; start: string; workoutId: string; values: Record<string, number> }
export interface ExerciseInfo {
  key: string; title: string; category: ExCategory; kind: ExKind; muscle: string | null; points: ExPoint[];
  /** Image de l'exercice fournie par Hevy */
  thumb?: string | null;
}

function kindOf(e: HevyExercise, t: HevyTemplate | undefined, own: boolean): ExKind {
  const work = e.sets.filter(s => s.type !== 'warmup');
  if (own) { // séance PlannerOS : ce qui est noté dit tout
    const load = work.some(s => s.weight_kg);
    if (work.every(s => !s.reps && s.duration_seconds)) return load ? 'loadtime' : 'duration';
    return load ? 'weight' : 'reps';
  }
  const type = t?.type ?? '';
  if (/duration/.test(type) && !/distance/.test(type)) return 'duration';
  if (/weight/.test(type) && !/bodyweight/.test(type) && work.some(s => (s.weight_kg ?? 0) > 0)) return 'weight';
  if (!type) {
    if (work.some(s => (s.weight_kg ?? 0) > 0)) return 'weight';
    if (work.every(s => !s.reps && s.duration_seconds)) return 'duration';
  }
  return 'reps';
}

function exerciseValues(e: HevyExercise, kind: ExKind): Record<string, number> {
  const work = e.sets.filter(s => s.type !== 'warmup');
  const reps = work.map(s => s.reps ?? 0);
  const maxWeight = Math.max(...work.map(s => s.weight_kg ?? 0));
  if (kind === 'duration' || kind === 'loadtime') {
    const d = work.map(s => s.duration_seconds ?? 0);
    return { totalDuration: d.reduce((a, b) => a + b, 0), maxDuration: Math.max(0, ...d), ...(kind === 'loadtime' ? { maxWeight } : {}) };
  }
  const v: Record<string, number> = { totalReps: reps.reduce((a, b) => a + b, 0), maxReps: Math.max(0, ...reps), sets: work.length };
  if (kind === 'weight') {
    v.volume = work.reduce((a, s) => a + setVolume(s), 0);
    v.maxWeight = maxWeight;
  }
  return v;
}

/** Tous les exercices pratiqués, avec leur historique (du plus ancien au plus récent) */
export function buildExercises(workouts: HevyWorkout[], templates: Record<string, HevyTemplate>): ExerciseInfo[] {
  const map = new Map<string, ExerciseInfo>();
  /** Le type dépend de toutes les séances (tractions d'abord sans lest, puis lestées) : les valeurs se calculent à la fin */
  const entries = new Map<string, { e: HevyExercise; kind: ExKind; point: ExPoint }[]>();
  const sorted = [...workouts].sort((a, b) => a.start_time.localeCompare(b.start_time));
  for (const w of sorted) {
    const date = workoutDate(w);
    if (w.garmin) {
      const g = w.garmin;
      const isRun = /run|trail|treadmill/.test(g.type);
      const isBike = /cycl|bik|ride/.test(g.type);
      if (!(isRun || isBike) || !g.distance) continue;
      const key = isRun ? 'run' : 'bike';
      const info = map.get(key) ?? { key, title: isRun ? 'Course à pied' : 'Vélo', category: key as ExCategory, kind: key as ExKind, muscle: null, points: [] };
      const values: Record<string, number> = { distance: g.distance / 1000, duration: g.duration / 60 };
      if (isRun && g.distance >= 500) values.pace = g.duration / (g.distance / 1000);
      if (isBike && g.duration) values.speed = (g.distance / 1000) / (g.duration / 3600);
      if (g.avgHr) values.avgHr = g.avgHr;
      if (g.trainingLoad) values.load = g.trainingLoad;
      info.points.push({ date, start: w.start_time, workoutId: w.id, values });
      map.set(key, info);
      continue;
    }
    // Le même exercice fait en plusieurs fois dans la séance compte comme un seul
    const byKey = new Map<string, HevyExercise>();
    for (const e of w.exercises) { const k = e.exercise_template_id || e.title, had = byKey.get(k); byKey.set(k, had ? { ...had, sets: [...had.sets, ...e.sets] } : e); }
    for (const e of byKey.values()) {
      if (!e.sets.some(s => s.type !== 'warmup')) continue;
      const t = templates[e.exercise_template_id];
      const key = e.exercise_template_id || e.title;
      const info = map.get(key) ?? {
        key, title: e.title, kind: 'reps', category: 'street' as ExCategory,
        muscle: t?.primary ? MUSCLE_GROUPS[t.primary] ?? 'Autre' : null, points: [], thumb: t?.thumb ?? null,
      };
      info.title = e.title;
      const point: ExPoint = { date, start: w.start_time, workoutId: w.id, values: {} };
      info.points.push(point);
      map.set(key, info);
      entries.set(key, [...(entries.get(key) ?? []), { e, kind: kindOf(e, t, !!w.gym || !!e.hv), point }]);
    }
  }
  for (const [key, list] of entries) {
    const info = map.get(key)!, kinds = list.map(x => x.kind);
    info.kind = (['weight', 'loadtime', 'reps', 'duration'] as const).find(k => kinds.includes(k)) ?? 'reps';
    info.category = info.kind === 'weight' ? 'gym' : 'street';
    for (const x of list) x.point.values = exerciseValues(x.e, info.kind);
  }
  return [...map.values()].sort((a, b) => b.points.length - a.points.length);
}

const isBetter = (m: Metric, a: number, b: number) => (m.better === 'up' ? a > b : a < b);

export interface Trend { metric: Metric; last: number; prev: number; delta: number; better: boolean }

export function formatDelta(t: Trend) {
  const sign = t.delta > 0 ? '+' : '−';
  const abs = Math.abs(t.delta);
  if (t.metric.id === 'pace') return `${sign}${Math.round(abs)} s/km`;
  if (t.metric.id === 'totalDuration' || t.metric.id === 'maxDuration') return `${sign}${Math.round(abs)} s`;
  if (t.metric.id === 'volume' || t.metric.id === 'maxWeight') return `${sign}${Math.round(abs).toLocaleString('fr-FR')} kg`;
  if (t.metric.id === 'distance') return `${sign}${(Math.round(abs * 10) / 10).toLocaleString('fr-FR')} km`;
  return `${sign}${Math.round(abs)} réps`;
}

export interface Record_ { metric: Metric; value: number; date: string }

export function records(ex: ExerciseInfo): Record_[] {
  const out: Record_[] = [];
  for (const m of METRICS[ex.kind]) {
    let best: ExPoint | null = null;
    for (const p of ex.points) {
      const v = p.values[m.id];
      if (v === undefined || v === 0 || (v < 0 && m.id !== 'maxWeight')) continue;
      if (!best || isBetter(m, v, best.values[m.id])) best = p;
    }
    if (best) out.push({ metric: m, value: best.values[m.id], date: best.date });
  }
  return out;
}

/** Mesures qui ont au moins une valeur (pas de volume pour un exercice toujours fait avec une assistance…) */
export const usedMetrics = (ex: ExerciseInfo) => METRICS[ex.kind].filter(m => ex.points.some(p => p.values[m.id]));

export type Span = '3m' | 'year' | 'all';
export const SPANS: [Span, string][] = [['3m', '3 mois'], ['year', 'Année'], ['all', 'Total']];
/** Premier jour de la période : trois mois pleins, douze mois, ou la première valeur. La courbe va toujours jusqu'à aujourd'hui */
export function spanStart(span: Span, today: string, first: string | undefined): string {
  if (span === 'all') return first && first < today ? first : spanStart('3m', today, undefined);
  const t = parseISO(today);
  return format(new Date(t.getFullYear(), t.getMonth() - (span === '3m' ? 3 : 11), 1), 'yyyy-MM-dd');
}

/** Message de progrès pour une séance donnée (null si rien ne s'est amélioré) */
export function progressMessages(exercises: ExerciseInfo[], workoutId: string) {
  const out: { exerciseKey: string; text: string }[] = [];
  for (const ex of exercises) {
    const idx = ex.points.findIndex(p => p.workoutId === workoutId);
    if (idx < 1) continue;
    const metric = METRICS[ex.kind].find(m => m.id === MAIN_METRIC[ex.kind])!;
    const cur = ex.points[idx].values[metric.id], prev = ex.points[idx - 1].values[metric.id];
    if (cur === undefined || prev === undefined || !isBetter(metric, cur, prev)) continue;
    const t: Trend = { metric, last: cur, prev, delta: cur - prev, better: true };
    out.push({ exerciseKey: ex.key, text: `Tu viens d'améliorer ${ex.title} : ${metric.label.toLowerCase()} ${metric.fmt(cur)} (${formatDelta(t)}).` });
  }
  return out;
}
