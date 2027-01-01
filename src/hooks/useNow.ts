// L'heure, relue régulièrement tant qu'un chrono est affiché (et tout de suite au retour sur l'app).
import { useEffect, useState } from 'react';

export function useNow(on: boolean, every = 1000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [on, every]);
  return now;
}
