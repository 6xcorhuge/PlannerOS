// Séance en cours, quel que soit l'onglet : fin du repos (son), écran gardé allumé, séance oubliée.
import { useEffect, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { playFocusEndSound } from '@/lib/audio';
import { finishSession } from '@/sport/gym/actions';
import { isForgotten, stopRest, useLive } from '@/sport/gym/live';
import { useSportUI } from '@/sport/gym/ui';
import { giveUp } from './SessionScreen';
import { ForgottenSheet } from './SessionSheets';

export function LiveManager() {
  const l = useLive(s => s.live);
  const until = l?.rest?.until;
  const sound = useAppStore(s => s.settings.soundEnabled);
  const { vibrateSuccess } = useHaptics();
  const [forgotten, setForgotten] = useState(() => isForgotten(useLive.getState().live));

  // Le repos finit à une heure donnée, même si l'app a été quittée entre-temps
  useEffect(() => {
    if (!until) return;
    const end = () => {
      const late = Date.now() - until;
      if (late < 0) return;
      useLive.getState().patch('live', x => (x.rest?.until === until ? stopRest(x) : x));
      if (late < 10_000) { vibrateSuccess(); if (sound) playFocusEndSound(); }
    };
    const id = window.setTimeout(end, Math.max(0, until - Date.now()));
    document.addEventListener('visibilitychange', end);
    return () => { window.clearTimeout(id); document.removeEventListener('visibilitychange', end); };
  }, [until, sound]); // eslint-disable-line react-hooks/exhaustive-deps

  // À l'ouverture et au retour sur l'app : toujours ouverte après 3 h ?
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') setForgotten(isForgotten(useLive.getState().live)); };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);

  // Écran allumé pendant la séance, quand le téléphone le permet (il faut le redemander à chaque retour)
  const on = !!l && !forgotten;
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null, stop = false;
    const ask = () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released) || isForgotten(useLive.getState().live)) return;
      navigator.wakeLock.request('screen').then(x => { if (stop) void x.release(); else lock = x; }, () => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { stop = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, [on]);

  const show = forgotten ? l : null;
  return (
    <ForgottenSheet l={show}
      onContinue={() => { setForgotten(false); useLive.getState().patch('live', x => ({ ...x, asked: Date.now() })); }}
      onQuit={() => { setForgotten(false); if (l) giveUp(l); }}
      onFinish={() => { setForgotten(false); if (l && finishSession(l, new Date(l.at!).toISOString())) { useSportUI.getState().go('calendar'); useAppStore.getState().setActiveTab('sport'); } }} />
  );
}
