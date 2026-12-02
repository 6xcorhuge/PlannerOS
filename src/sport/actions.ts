// Ajouter des activités reçues (validation) : seule, en groupe, rattachée à une séance prévue.
// Lance ensuite la célébration de la flamme et la synthèse de l'IA.
import { generateId } from '@/lib/dateUtils';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from './useSportStore';

export interface ValidateOptions {
  /** Regrouper les activités sous ce titre */
  groupTitle?: string;
  /** Séance prévue (date) que ces activités remplissent */
  target?: string;
  /** Pas de célébration (ajout silencieux) */
  silent?: boolean;
}

export function validateActivities(ids: string[], opts: ValidateOptions = {}) {
  const sport = useSportStore.getState();
  const code = useAppStore.getState().settings.syncCode;
  const plan = sport.plan;
  const pending = { ...(plan.pending ?? {}) };
  ids.forEach(id => delete pending[id]);
  const groups = { ...(plan.groups ?? {}) };
  const matches = { ...plan.matches };
  let unitId = ids[0];
  if (opts.groupTitle && ids.length > 1) {
    const gid = generateId();
    groups[gid] = { title: opts.groupTitle, members: ids, createdAt: Date.now() };
    unitId = `grp-${gid}`;
  }
  if (opts.target) matches[unitId] = opts.target;
  sport.updatePlan({ pending, groups, matches }, code);
  sport.removeMessages(ids.map(id => `pending-${id}`));
  if (!opts.silent) sport.celebrate({ unitIds: [unitId], at: Date.now() });
  return unitId;
}
