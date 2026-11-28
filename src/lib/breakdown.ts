// Découpage d'une tâche floue en petites étapes concrètes (« ranger l'appart »
// → 5 actions de quelques minutes). Avec une clé API : IA ; sinon modèles locaux.

export interface BreakdownResult {
  steps: string[];
  source: 'ai' | 'local';
}

const LOCAL_TEMPLATES: Array<{ keywords: string[]; steps: string[] }> = [
  {
    keywords: ['courses', 'supermarche', 'faire les course'],
    steps: [
      'Vérifier le frigo et les placards',
      'Écrire la liste',
      'Prendre sacs et carte',
      'Faire les courses',
      'Ranger les courses',
    ],
  },
  {
    keywords: ['range', 'menage', 'nettoy', 'aspirat', 'appart', 'chambre', 'cuisine', 'vaisselle'],
    steps: [
      'Lancer un minuteur de 15 min',
      'Jeter ce qui traîne (déchets, emballages)',
      'Ramasser le linge et le mettre au sale',
      'Remettre les objets à leur place',
      'Essuyer les surfaces',
      "Passer l'aspirateur ou le balai",
    ],
  },
  {
    keywords: ['devoir', 'revis', 'etudi', 'exam', 'partiel', 'cours', 'memoire', 'these'],
    steps: [
      'Sortir le cours et le matériel',
      'Relire les consignes',
      'Faire la première partie (15 min)',
      'Pause de 5 min',
      'Faire la partie suivante',
      'Relire et ranger',
    ],
  },
  {
    keywords: ['mail', 'courriel', 'inbox', 'message'],
    steps: [
      'Ouvrir la boîte mail',
      'Archiver ou supprimer ce qui ne sert à rien',
      'Répondre aux messages de moins de 2 min',
      'Noter ceux qui demandent plus de temps',
    ],
  },
  {
    keywords: ['rapport', 'redig', 'ecrire', 'presentation', 'slide', 'note', 'article', 'lettre'],
    steps: [
      'Ouvrir le document',
      'Écrire le plan en 3 points',
      'Rédiger la première partie sans se corriger',
      'Rédiger la suite',
      'Relire et corriger',
    ],
  },
  {
    keywords: ['appel', 'appeler', 'telephon', 'rdv', 'rendez-vous', 'prendre rendez'],
    steps: [
      'Trouver le numéro ou le site',
      'Noter ce que tu veux dire ou demander',
      'Appeler',
      'Noter la réponse et la date',
    ],
  },
  {
    keywords: ['admin', 'papier', 'impot', 'caf', 'dossier', 'formulaire', 'facture', 'banque'],
    steps: [
      'Rassembler les documents nécessaires',
      'Ouvrir le site ou le formulaire',
      'Remplir les informations de base',
      'Joindre les documents',
      'Envoyer et garder la confirmation',
    ],
  },
  {
    keywords: ['sport', 'footing', 'courir', 'gym', 'muscu', 'seance', 'yoga', 'velo'],
    steps: [
      'Préparer la tenue',
      'Remplir la gourde',
      "S'échauffer 5 min",
      'Faire la séance',
      "S'étirer 5 min",
    ],
  },
];

const DEFAULT_STEPS = [
  'Préparer ce dont tu as besoin (2 min)',
  'Faire la toute première petite action',
  'Avancer 10 min sans t\'arrêter',
  'Faire une courte pause',
  'Terminer et vérifier',
];

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export function breakdownLocal(title: string): string[] {
  const t = normalize(title);
  const template = LOCAL_TEMPLATES.find(tpl => tpl.keywords.some(k => t.includes(k)));
  return template?.steps ?? DEFAULT_STEPS;
}

async function breakdownWithAI(
  title: string,
  notes: string | undefined,
  durationMinutes: number,
  apiKey: string,
  provider: 'openai' | 'gemini'
): Promise<string[]> {
  const prompt =
    `Découpe cette tâche en 3 à 6 étapes concrètes pour une personne TDAH. ` +
    `Chaque étape commence par un verbe, tient en moins de 8 mots et dure 5 à 15 min ; ` +
    `la première doit être très facile (moins de 2 min). Durée totale prévue : ${durationMinutes} min. ` +
    `Tâche : « ${title} »${notes ? `. Notes : ${notes}` : ''}. ` +
    `Réponds uniquement en JSON : {"steps":["..."]}`;

  let raw = '';
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 300,
        response_format: { type: 'json_object' },
      }),
    });
    if (!res.ok) throw new Error('OpenAI');
    const data = await res.json() as { choices?: Array<{ message: { content: string } }> };
    raw = data.choices?.[0]?.message?.content ?? '';
  } else {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );
    if (!res.ok) throw new Error('Gemini');
    const data = await res.json() as { candidates?: Array<{ content: { parts: Array<{ text: string }> } }> };
    raw = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  }

  const json = raw.match(/\{[\s\S]*\}/)?.[0];
  const steps = json ? (JSON.parse(json) as { steps?: unknown }).steps : null;
  if (!Array.isArray(steps)) throw new Error('Réponse invalide');
  return steps
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map(s => s.trim().slice(0, 80))
    .slice(0, 8);
}

/** IA si une clé est configurée (repli local en cas d'échec), sinon modèles locaux. */
export async function breakdownTask(
  title: string,
  notes: string | undefined,
  durationMinutes: number,
  apiKey: string,
  provider: 'openai' | 'gemini'
): Promise<BreakdownResult> {
  if (apiKey) {
    try {
      const steps = await breakdownWithAI(title, notes, durationMinutes, apiKey, provider);
      if (steps.length > 0) return { steps, source: 'ai' };
    } catch {
      // Repli sur les modèles locaux
    }
  }
  return { steps: breakdownLocal(title), source: 'local' };
}
