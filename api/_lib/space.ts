// Identifiant d'espace de synchro dérivé du code secret (jamais stocké en clair)
import { createHash } from 'node:crypto';

export function normalizeCode(value: unknown): string | null {
  const code = typeof value === 'string' ? value.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  return code.length >= 16 && code.length <= 64 ? code : null;
}

export function spaceId(code: string): string {
  return createHash('sha256').update(`planneros-sync:${code}`).digest('hex').slice(0, 40);
}
