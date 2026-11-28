// GET /api/ics-proxy?url=... : récupère un calendrier .ics (iCloud, Google…)
// côté serveur pour contourner le CORS, sans passer par un proxy public tiers.
import { handle, json } from './_lib/push.js';

const MAX_BYTES = 5_000_000;

export const GET = handle(async (req) => {
  const raw = new URL(req.url).searchParams.get('url');
  if (!raw) return json({ error: 'Paramètre url manquant' }, 400);

  let target: URL;
  try {
    target = new URL(raw.trim().replace(/^webcal:\/\//i, 'https://'));
  } catch {
    return json({ error: 'URL invalide' }, 400);
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    return json({ error: 'Protocole non supporté' }, 400);
  }
  // Pas d'accès au réseau interne
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[?::1\]?$)/i.test(target.hostname)) {
    return json({ error: 'Adresse non autorisée' }, 400);
  }

  const upstream = await fetch(target, {
    headers: { 'User-Agent': 'PlannerOS/1.0 CalendarSync', Accept: 'text/calendar, text/plain, */*' },
    redirect: 'follow',
    signal: AbortSignal.timeout(10_000),
  });
  if (!upstream.ok) return json({ error: `Erreur distante ${upstream.status}` }, 502);

  const body = await upstream.text();
  if (body.length > MAX_BYTES) return json({ error: 'Calendrier trop volumineux' }, 413);
  if (!body.includes('BEGIN:VCALENDAR')) return json({ error: "Ce lien n'est pas un calendrier .ics" }, 422);

  return new Response(body, {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' },
  });
});
