// Musculation : ouvre les données au démarrage, les échange avec les autres appareils (lancement, retour sur l'app,
// toutes les 2 min, 3 s après un changement) et donne les séances au reste de l'onglet Sport.
import { useEffect } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { selectGone, selectLinks, selectSessions, useGym } from '@/sport/gym/store';
import { toWorkout } from '@/sport/gym/session';
import { useSportStore } from '@/sport/useSportStore';

const PERIODIC_MS = 120_000;
const AFTER_CHANGE_MS = 3_000;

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

  const edits = useGym(s => s.edits);
  useEffect(() => {
    if (!code || !edits) return;
    const timer = window.setTimeout(() => { if (navigator.onLine) void useGym.getState().sync(code); }, AFTER_CHANGE_MS);
    return () => window.clearTimeout(timer);
  }, [edits, code]);
  return null;
}
