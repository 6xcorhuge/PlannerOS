// Apple Santé : un raccourci de l'iPhone dépose les mesures à une adresse privée, l'app les range ici (voir api/_lib/sante.ts).
// Elles vont dans le même élément que les mesures du jour (« mes:<date> », chiffré), sous « s_<mesure> » : ce qu'on note à la main l'emporte.
import { usePrefs } from '@/lib/prefs';
import { toLocalDateStr } from '@/lib/dateUtils';
import { useGym } from './store';
import { santeKey } from './measures';

interface Sample { m: string; d: string; t: number; v: number }
export const SANTE_PREF = 'cfg:sante';
export interface SantePref { on: boolean; /** dernière réception (ms) */ at?: number; /** mesures reçues en tout */ n?: number }
const pref = () => usePrefs.getState().items[SANTE_PREF]?.data as SantePref | undefined;
export const setSante = (p: SantePref) => usePrefs.getState().put(SANTE_PREF, p);

/** Adresse du raccourci, la même sur tous les appareils : tirée du code de synchro */
export async function santeUrl(code: string): Promise<string> {
  const text = `planneros-sante:${code.toUpperCase().replace(/[^A-Z0-9]/g, '')}`;
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${window.location.origin}/api/sante/${hex.slice(0, 40)}`;
}

async function call(code: string, body: object) {
  const res = await fetch('/api/budget/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, scope: 'sante', ...body }) });
  const r = (await res.json().catch(() => ({}))) as { scope?: string; drops?: Record<string, Sample[]>; error?: string };
  if (!res.ok || r.scope !== 'sante' || !r.drops) throw new Error(r.error ?? 'Le serveur ne répond pas');
  return r.drops;
}
export const stopSante = (code: string) => call(code, { off: true });

let busy = false;
/** Récupère ce qui attend. Renvoie le nombre de mesures nouvelles ou changées */
export async function takeSante(code: string): Promise<number> {
  if (busy) return 0;
  busy = true;
  try {
    const drops = await call(code, {}), ids = Object.keys(drops);
    if (!ids.length) return 0;
    await useGym.getState().load();
    const first = new Map<string, Sample>();
    for (const s of Object.values(drops).flat()) { const k = `${s.m}|${s.d}`, had = first.get(k); if (!had || s.t < had.t) first.set(k, s); }
    const { items } = useGym.getState(), today = toLocalDateStr(), put: Record<string, Record<string, number>> = {};
    const recent = toLocalDateStr(new Date(Date.now() - 2 * 86_400_000));
    let n = 0;
    for (const s of first.values()) {
      if (s.d > today) continue;
      const key = `mes:${s.d}`, cur = items[key];
      const day = put[key] ?? { ...(cur && !cur.deleted ? (cur.data as Record<string, number>) : {}) }, id = santeKey(s.m);
      // Déjà là : on n'y touche plus, sauf les tout derniers jours (0 : effacée par la personne)
      if (day[id] === s.v || day[id] === 0 || (day[id] !== undefined && s.d < recent)) continue;
      day[id] = s.v; put[key] = day; n++;
    }
    if (n) { useGym.getState().putAll(put); await useGym.getState().sync(code); }
    await call(code, { done: ids });
    setSante({ on: true, at: Date.now(), n: (pref()?.n ?? 0) + n });
    return n;
  } finally { busy = false; }
}
