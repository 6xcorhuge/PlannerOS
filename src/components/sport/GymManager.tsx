// Musculation : ouvre les données au démarrage, les échange avec les autres appareils (lancement, retour sur l'app,
// toutes les 2 min, 3 s après un changement) et donne les séances au reste de l'onglet Sport.
import { useEffect } from 'react';
import { usePrefs } from '@/lib/prefs';
import { useAppStore } from '@/store/useAppStore';
import { selectGone, selectLinks, selectSessions, useGym } from '@/sport/gym/store';
import { SANTE_PREF, takeSante, type SantePref } from '@/sport/gym/sante';
import { toWorkout } from '@/sport/gym/session';
import { useSportStore } from '@/sport/useSportStore';

const PERIODIC_MS = 120_000;
const AFTER_CHANGE_MS = 3_000;
const SANTE_MS = 300_000;

export function GymManager() {
  const code = useAppStore(s => s.settings.syncCode);
  const items = useGym(s => s.items);
  const sessions = selectSessions(items), links = selectLinks(items), gone = selectGone(items);

  useEffect(() => { void useGym.getState().load(); }, []);
  useEffect(() => { useSportStore.getState().setGym(sessions.map(toWorkout), links, gone); }, [sessions, links, gone]);

  useEffect(() => {
    if (!code) return;
    const run = () => { if (navigator.onLine && document.visibilityState === 'visible') void useGym.getState().sync(code); };
    run();
    const id = window.setInterval(run, PERIODIC_MS);
    document.addEventListener('visibilitychange', run);
    window.addEventListener('online', run);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', run); window.removeEventListener('online', run); };
  }, [code]);

  // Mesures déposées par le raccourci Apple Santé, si la personne l'a relié
  const sante = usePrefs(s => !!(s.items[SANTE_PREF]?.data as SantePref | undefined)?.on);
  useEffect(() => {
    if (!code || !sante) return;
    const run = () => { if (navigator.onLine && document.visibilityState === 'visible') void takeSante(code).catch(() => undefined); };
    run();
    const id = window.setInterval(run, SANTE_MS);
    document.addEventListener('visibilitychange', run);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', run); };
  }, [code, sante]);

  const edits = useGym(s => s.edits);
  useEffect(() => {
    if (!code || !edits) return;
    const timer = window.setTimeout(() => { if (navigator.onLine) void useGym.getState().sync(code); }, AFTER_CHANGE_MS);
    return () => window.clearTimeout(timer);
  }, [edits, code]);
  return null;
}
