// Synchro des réglages entre appareils (même code de synchro), clé d'API de l'IA comprise.
//
// Chaque réglage est un élément « set:<nom> » de la synchro des préférences, la version la plus
// récente gagne. Les valeurs sont chiffrées sur l'appareil (AES-GCM, clé tirée du code de synchro) :
// le serveur ne stocke rien de lisible.
//
// Premier envoi d'un réglage jamais synchronisé : horodatage « faible » (1 = valeur par défaut,
// 2 = valeur choisie), pour qu'un nouvel appareil aux réglages par défaut n'écrase jamais les vrais
// réglages d'un autre. Un réglage modifié ensuite porte l'heure réelle.
import type { AppSettings } from '@/types';
import { DEFAULT_SETTINGS } from '@/lib/db';
import { usePrefs } from '@/lib/prefs';
import { seal, unseal } from '@/lib/seal';
import { useAppStore } from '@/store/useAppStore';

/** Propres à chaque appareil : le code lui-même, les notifications (liées à l'appareil), les calendriers (synchro à part) */
const LOCAL_ONLY = new Set<string>(['syncCode', 'pushEnabled', 'calendarFeeds']);
const WEAK_DEFAULT = 1;
const WEAK_CHOSEN = 2;

const syncedKeys = (s: AppSettings) =>
  [...new Set([...Object.keys(DEFAULT_SETTINGS), ...Object.keys(s)])]
    .filter(k => !LOCAL_ONLY.has(k) && k !== 'id') as (keyof AppSettings)[];

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// ---------- Synchro ----------
let applying = false;
/** Réglages changés ici : numéro d'ordre du dernier changement, et envois en cours de chiffrement.
 *  Une synchro déjà commencée ne doit jamais remettre l'ancienne valeur par-dessus. */
let seq = 0;
const changedAt = new Map<string, number>();
const sealing = new Map<string, number>();

/** Avant la synchro : publie les réglages jamais envoyés (horodatage faible) */
export async function seedSettings() {
  const { settings } = useAppStore.getState();
  const code = settings.syncCode;
  if (!code || !crypto?.subtle) return;
  const prefs = usePrefs.getState();
  prefs.setCode(code);
  for (const k of syncedKeys(settings)) {
    if (usePrefs.getState().items[`set:${k}`]) continue;
    const isDefault = same(settings[k], DEFAULT_SETTINGS[k]);
    const start = seq;
    const data = await seal(code, settings[k]);
    // Changé pendant le chiffrement : la vraie valeur part de son côté, avec l'heure réelle
    if (usePrefs.getState().items[`set:${k}`] || (changedAt.get(k) ?? 0) > start) continue;
    prefs.put(`set:${k}`, data, isDefault ? WEAK_DEFAULT : WEAK_CHOSEN);
  }
}

/** Après la synchro : applique les réglages venus d'un autre appareil */
export async function applyRemoteSettings() {
  const { settings, updateSettings } = useAppStore.getState();
  const code = settings.syncCode;
  if (!code || !crypto?.subtle) return;
  const start = seq;
  const busy = new Set(sealing.keys());
  const items = usePrefs.getState().items;
  const patch: Partial<AppSettings> = {};
  for (const k of syncedKeys(settings)) {
    const item = items[`set:${k}`];
    if (!item || item.deleted) continue;
    const { ok, value } = await unseal(code, item.data);
    if (!ok) continue; // chiffré avec un autre code : sera remplacé
    if (!same(value, settings[k])) (patch as Record<string, unknown>)[k] = value;
  }
  for (const k of Object.keys(patch)) if (busy.has(k) || (changedAt.get(k) ?? 0) > start) delete (patch as Record<string, unknown>)[k];
  if (!Object.keys(patch).length || useAppStore.getState().settings.syncCode !== code) return;
  // Le changement est immédiat, seul l'enregistrement est attendu : un réglage touché entre-temps est bien vu
  applying = true;
  let saving: Promise<void>;
  try { saving = updateSettings(patch); } finally { applying = false; }
  await saving;
}

/** Un réglage changé sur cet appareil : envoyé avec l'heure réelle (il gagne) */
export function watchSettings() {
  return useAppStore.subscribe((st, prev) => {
    if (applying || st.settings === prev.settings) return;
    const code = st.settings.syncCode;
    if (!code || !crypto?.subtle || code !== prev.settings.syncCode) return;
    for (const k of syncedKeys(st.settings)) {
      if (same(st.settings[k], prev.settings[k])) continue;
      const n = ++seq;
      changedAt.set(k, n);
      sealing.set(k, n);
      void seal(code, st.settings[k])
        .then(data => { if (changedAt.get(k) === n) usePrefs.getState().put(`set:${k}`, data); })
        .finally(() => { if (sealing.get(k) === n) sealing.delete(k); });
    }
  });
}
