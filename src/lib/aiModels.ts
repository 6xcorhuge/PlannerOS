// Modèles d'IA utilisés (en un seul endroit pour suivre les mises à jour des fournisseurs).
// Gemini : alias « latest » qui suit automatiquement le dernier modèle Flash
// (gemini-2.0-flash a été arrêté par Google le 1er juin 2026).
// OpenAI : gpt-4o-mini est arrêté le 14 janvier 2027 ; gpt-5.4-mini le remplace.
export const OPENAI_MODEL = 'gpt-5.4-mini';
export const GEMINI_MODEL = 'gemini-flash-latest';

export const GEMINI_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

/** Transforme une réponse d'erreur des API en message compréhensible. */
export async function describeApiError(res: Response, provider: 'openai' | 'gemini'): Promise<string> {
  const name = provider === 'openai' ? 'OpenAI' : 'Gemini';
  if (res.status === 401 || res.status === 403) return `Clé API ${name} refusée : vérifie-la dans Paramètres › Avancé.`;
  if (res.status === 429) return `Quota ${name} atteint (trop de requêtes ou crédit épuisé).`;
  const body = await res.json().catch(() => null) as { error?: { message?: string } } | null;
  const detail = body?.error?.message;
  if (res.status === 400 && detail?.toLowerCase().includes('api key')) {
    return `Clé API ${name} invalide : vérifie-la dans Paramètres › Avancé.`;
  }
  return `Erreur ${name} (${res.status})${detail ? ` : ${detail.slice(0, 120)}` : ''}`;
}
