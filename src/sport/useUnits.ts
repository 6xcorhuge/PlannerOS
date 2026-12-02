// Activités « ajoutées » (hors attente) regroupées, et activités encore en attente.
import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useSportStore } from './useSportStore';
import { applyGroups } from './groups';
import { isPending } from './plan';

export function useUnits() {
  const { workouts, plan } = useSportStore(useShallow(s => ({ workouts: s.workouts, plan: s.plan })));
  // Recalcul chaque minute : une activité en attente est ajoutée toute seule au bout de 2 h
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    if (!Object.keys(plan.pending ?? {}).length) return;
    const t = window.setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 60_000);
    return () => window.clearInterval(t);
  }, [plan.pending]);
  return useMemo(() => {
    const now = Date.now();
    const pending = workouts.filter(w => isPending(plan, w.id, now));
    const pendingIds = new Set(pending.map(w => w.id));
    const validated = workouts.filter(w => !pendingIds.has(w.id));
    return { pending, validated, units: applyGroups(validated, plan.groups) };
  }, [workouts, plan, minute]); // eslint-disable-line react-hooks/exhaustive-deps
}
