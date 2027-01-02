// Mesures envoyées par un raccourci Apple (une app web ne peut pas lire Santé elle-même).
// Le raccourci connaît une adresse tirée du code de synchro : elle permet de déposer, jamais de lire.
// Ce qui attend est chiffré avec cette adresse, que le serveur ne garde pas ; l'app le récupère puis l'efface.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { getStore } from './store.js';

export interface Sample { m: string; /** jour AAAA-MM-JJ */ d: string; /** minute du jour */ t: number; v: number }
const MAX_WAITING = 400;
const hash = (s: string) => createHash('sha256').update(s);
/** Même calcul que dans l'app (src/sport/gym/sante.ts) */
export const santeToken = (code: string) => hash(`planneros-sante:${code}`).digest('hex').slice(0, 40);
const place = (token: string) => hash(`lieu:${token}`).digest('hex').slice(0, 40);
const k = { on: (t: string) => `planneros:sante:on:${place(t)}`, wait: (t: string) => `planneros:sante:w:${place(t)}` };
const secret = (token: string) => hash(`cle:${token}`).digest();

function lock(token: string, value: unknown) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', secret(token), iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
function unlock(token: string, text: string): Sample[] {
  try {
    const b = Buffer.from(text, 'base64'), d = createDecipheriv('aes-256-gcm', secret(token), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')) as Sample[];
  } catch { return []; }
}

// ——— Lecture de ce que le raccourci envoie ———
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const KINDS: [RegExp, string, number, number][] = [
  // « indice de masse corporelle » avant « masse… » ; bornes : au-delà, ce n'est pas cette mesure
  [/imc|bmi|indice de masse corporelle(?! maigre)/, 'imc', 8, 90], [/maigre|lean/, 'maigre', 10, 300], [/gras|grais|fat/, 'gras', 2, 75], [/poids|weight/, 'poids', 20, 400],
];
const MONTHS = ['jan', 'fev|feb', 'mar', 'avr|apr', 'mai|may', 'juin|jun', 'juil|jul', 'aou|aug', 'sep', 'oct', 'nov', 'dec'].map(m => new RegExp(`\\b(?:${m})`));
const two = (n: number) => String(n).padStart(2, '0');
/** Date telle que l'iPhone l'écrit : ISO, « 2 janv. 2027 à 08:12 », « 02/01/2027 08:12 », « Jan 2, 2027 at 8:12 PM » */
export function readDate(text: string): { d: string; t: number } | null {
  const s = fold(text);
  let y = 0, mo = 0, da = 0;
  const iso = /(20\d\d|19\d\d)-(\d{1,2})-(\d{1,2})/.exec(s), fr = /(\d{1,2})[/.](\d{1,2})[/.](20\d\d|19\d\d)/.exec(s);
  if (iso) [y, mo, da] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (fr) [y, mo, da] = [Number(fr[3]), Number(fr[2]), Number(fr[1])];
  else {
    mo = MONTHS.findIndex(r => r.test(s)) + 1;
    y = Number(/\b(20\d\d|19\d\d)\b/.exec(s)?.[1] ?? 0);
    da = Number(/\b(\d{1,2})(?:er|st|nd|rd|th)?\b(?!\s*[:h]\s*\d)/.exec(s)?.[1] ?? 0);
  }
  if (!y || mo < 1 || mo > 12 || da < 1 || da > 31) return null;
  const h = /(\d{1,2})\s*[:h]\s*(\d{2})(?::\d{2})?(?:[.,]\d+)?\s*(am|pm)?/.exec(s);
  let hour = h ? Number(h[1]) : 0;
  if (h?.[3]) hour = (hour % 12) + (h[3] === 'pm' ? 12 : 0);
  return { d: `${y}-${two(mo)}-${two(da)}`, t: hour * 60 + (h ? Number(h[2]) : 0) };
}
/** « 98,4 », « 98.4 kg », « 18.4 % » */
const readNumber = (s: string) => { const m = /^\s*(\d{1,3}(?:[.,]\d+)?)\s*(kg|%|lbs?)?\s*$/i.exec(s.replace(/[\u00a0\u202f]/g, ' ')); return m ? Number(m[1].replace(',', '.')) * (/^lb/i.test(m[2] ?? '') ? 0.45359237 : 1) : null; };

/** Un champ par mesure : « valeurs | dates », une par ligne, dans le même ordre */
export function readField(name: string, text: string): Sample[] {
  const kind = KINDS.find(([r]) => r.test(fold(name)));
  if (!kind) return [];
  const [, m, lo, hi] = kind;
  const lines = text.split(/[\n|]+/).map(s => s.trim()).filter(Boolean);
  const values = lines.map(readNumber).filter((v): v is number => v !== null), dates = lines.filter(s => readNumber(s) === null).map(readDate);
  if (values.length !== dates.length) return [];
  return values.flatMap((v, i) => {
    // Santé donne parfois la masse grasse en part (0,184)
    const n = Math.round((m === 'gras' && v < 1 ? v * 100 : v) * 10) / 10, at = dates[i];
    return at && n >= lo && n <= hi ? [{ m, v: n, ...at }] : [];
  });
}

const say = (text: string, status = 200) => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Le raccourci dépose. La réponse est une phrase : il peut l'afficher telle quelle */
export async function santeDrop(req: Request, token: string): Promise<Response> {
  const store = getStore();
  if (!/^[a-f0-9]{40}$/.test(token) || !(await store.kvGet(k.on(token)))) return say('Adresse inconnue : copie-la de nouveau depuis PlannerOS (Sport, Carnet, Mesures).', 404);
  const body = await req.text();
  if (body.length > 1_500_000) return say('Trop de mesures d’un coup : choisis une période plus courte.', 413);
  const type = req.headers.get('content-type') ?? '', fields: [string, string][] = [];
  try {
    if (/multipart|urlencoded/.test(type)) for (const [name, v] of await new Response(body, { headers: { 'content-type': type } }).formData()) fields.push([name, typeof v === 'string' ? v : await v.text()]);
    else for (const [name, v] of Object.entries(JSON.parse(body) as Record<string, unknown>)) fields.push([name, Array.isArray(v) ? v.join('\n') : String(v)]);
  } catch { return say('Envoi illisible : dans le raccourci, choisis POST puis Formulaire.', 400); }
  // Une par jour et par mesure : la première de la journée, la plus comparable d'un jour à l'autre
  const first = new Map<string, Sample>(), empty: string[] = [];
  for (const [name, text] of fields) {
    const list = readField(name, text);
    if (!list.length && text.replace(/[|\s]/g, '')) empty.push(name);
    for (const s of list) { const key = `${s.m}|${s.d}`, had = first.get(key); if (!had || s.t < had.t) first.set(key, s); }
  }
  const samples = [...first.values()];
  const note = empty.length ? ` Non lu : ${empty.join(', ')}.` : '';
  if (!samples.length) return say(`Aucune mesure reçue.${note}`, empty.length ? 422 : 200);
  if ((await store.hashCount(k.wait(token))) >= MAX_WAITING) return say('Ouvre PlannerOS une fois pour récupérer ce qui attend.', 429);
  await store.hashSet(k.wait(token), { [randomBytes(9).toString('hex')]: { e: lock(token, samples) } });
  return say(`${samples.length} mesure${samples.length > 1 ? 's' : ''} envoyée${samples.length > 1 ? 's' : ''} à PlannerOS.${note}`);
}

/** L'app : ouvre l'adresse, efface ce qu'elle a déjà enregistré, et reçoit ce qui attend */
export async function santeTake(code: string, body: { done?: unknown; off?: unknown }) {
  const store = getStore(), token = santeToken(code);
  if (body.off === true) { await store.kvDel(k.on(token)); await store.kvDel(k.wait(token)); return { scope: 'sante', drops: {} }; }
  await store.kvSet(k.on(token), 1);
  const done = Array.isArray(body.done) ? body.done.filter((x): x is string => typeof x === 'string').slice(0, MAX_WAITING) : [];
  if (done.length) await store.hashDel(k.wait(token), done);
  const all = await store.hashGetAll<{ e: string }>(k.wait(token));
  return { scope: 'sante', drops: Object.fromEntries(Object.entries(all).map(([id, x]) => [id, unlock(token, x.e)])) };
}
