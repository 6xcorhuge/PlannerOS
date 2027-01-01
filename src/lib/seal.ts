// Chiffrement sur l'appareil avant l'envoi (AES-GCM, clé tirée du code de synchro) : réglages et mesures du corps.
// Le serveur ne stocke rien de lisible.
const te = new TextEncoder();
const keyCache = new Map<string, Promise<CryptoKey>>();
function keyFor(code: string) {
  let k = keyCache.get(code);
  if (!k) {
    k = crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveKey']).then(base =>
      crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: te.encode('planneros:reglages:v1'), iterations: 150_000, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
      ));
    keyCache.set(code, k);
  }
  return k;
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export async function seal(code: string, value: unknown): Promise<{ enc: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(code), te.encode(JSON.stringify(value ?? null))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv); out.set(ct, iv.length);
  return { enc: b64(out) };
}
export async function unseal(code: string, data: unknown): Promise<{ ok: boolean; value?: unknown }> {
  try {
    const raw = unb64((data as { enc: string }).enc);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, await keyFor(code), raw.slice(12));
    return { ok: true, value: JSON.parse(new TextDecoder().decode(pt)) };
  } catch {
    return { ok: false };
  }
}

