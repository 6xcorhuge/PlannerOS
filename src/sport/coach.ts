// Synthèse de séance par l'IA (clé Gemini ou OpenAI des Paramètres) :
// compare la séance à l'historique, juge le niveau, conseille la suite et encourage.
import { askAI } from '@/lib/aiModels';
import { useAppStore } from '@/store/useAppStore';
import { workoutDate, workoutStats, type HevyTemplate, type HevyWorkout } from './hevy';
import { buildExercises, METRICS, MAIN_METRIC } from './progress';

function describeWorkout(w: HevyWorkout) {
  const st = workoutStats(w);
  const lines = [`- ${w.title} (${workoutDate(w)}, ${st.minutes} min)`];
  if (w.garmin) {
    const g = w.garmin;
    const km = (g.distance ?? 0) / 1000;
    const pace = km ? g.duration / km : 0;
    lines.push(`  type ${g.type}, ${km.toFixed(2)} km, allure ${Math.floor(pace / 60)}:${String(Math.round(pace % 60)).padStart(2, '0')}/km, FC moy ${g.avgHr ?? '?'}, FC max ${g.maxHr ?? '?'}, ${g.calories ?? '?'} kcal, effet aérobie ${g.aerobicTE ?? '?'}`);
  }
  for (const e of w.exercises) {
    const sets = e.sets.filter(s => s.type !== 'warmup')
      .map(s => s.duration_seconds && !s.reps ? `${s.duration_seconds}s` : s.weight_kg ? `${s.reps}×${s.weight_kg}kg` : `${s.reps}`).join(', ');
    lines.push(`  ${e.title} : ${sets}${e.notes ? ` (note : ${e.notes})` : ''}`);
  }
  if (w.watch) lines.push(`  montre : FC moy ${w.watch.avgHr ?? '?'}, FC max ${w.watch.maxHr ?? '?'}, ${w.watch.calories ?? '?'} kcal`);
  return lines.join('\n');
}

export async function coachSummary(unit: HevyWorkout, all: HevyWorkout[], templates: Record<string, HevyTemplate>, week: { done: number; total: number }) {
  const { settings } = useAppStore.getState();
  if (!settings.apiKey) throw new Error('Ajoute ta clé IA dans Paramètres › Avancé pour recevoir une analyse de tes séances.');
  const parts = unit.members ?? [unit];
  const ids = new Set(parts.map(p => p.id));
  const exercises = buildExercises(all, templates);
  // Historique des exercices de cette séance (5 dernières séances, mesure principale)
  const history = exercises.filter(ex => ex.points.some(p => ids.has(p.workoutId))).map(ex => {
    const metric = METRICS[ex.kind].find(m => m.id === MAIN_METRIC[ex.kind])!;
    const pts = ex.points.slice(-6).map(p => `${p.date} ${metric.fmt(p.values[metric.id] ?? 0)}`).join(' | ');
    return `- ${ex.title} (${metric.label}) : ${pts}`;
  }).join('\n');

  const prompt = `Tu es un coach sportif bienveillant mais exigeant. Tu tutoies, en français.
Profil de l'athlète : ${settings.aiProfile || 'non renseigné'}
Semaine en cours : ${week.done} séance(s) prévue(s) faite(s) sur ${week.total}.

Séance qui vient d'être faite :
${parts.map(describeWorkout).join('\n')}

Historique des mêmes exercices (du plus ancien au plus récent, la dernière valeur est cette séance) :
${history || '(pas d\'historique)'}

Écris une synthèse de 80 à 130 mots, sans titre ni markdown, en 3 courts paragraphes :
1. Bilan chiffré : ce qui progresse, stagne ou baisse par rapport à l'historique.
2. Conseil concret pour la prochaine séance : si un exercice est maîtrisé (progression régulière ou nombre de répétitions élevé), propose une variante plus difficile précise ; sinon dis quoi consolider.
3. Un encouragement sincère, personnalisé, sans formule creuse.`;
  return (await askAI(settings.apiProvider, settings.apiKey, prompt)).trim();
}
