// Écran chargé à la demande. Après une mise à jour, l'app encore ouverte peut réclamer un ancien fichier
// qui n'existe plus : on recharge alors une fois pour prendre la nouvelle version.
import { lazy } from 'react';

export function lazyWithReload<T>(load: () => Promise<T>, pick: (m: T) => React.ComponentType<any>) {
  return lazy(async () => {
    try {
      const module = await load();
      sessionStorage.removeItem('planneros.chunkReload');
      return { default: pick(module) };
    } catch (err) {
      if (!sessionStorage.getItem('planneros.chunkReload')) {
        sessionStorage.setItem('planneros.chunkReload', '1');
        window.location.reload();
        return new Promise<never>(() => undefined);
      }
      throw err;
    }
  });
}
