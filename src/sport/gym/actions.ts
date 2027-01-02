// Gestes sur une séance entière : lancer, enregistrer, corriger, supprimer. Relie la séance au catalogue, au calendrier et à l'agenda.
import { Check, Trash2 } from 'lucide-react';
import { toLocalDateStr } from '@/lib/dateUtils';
import { notify } from '@/lib/notice';
import { workoutDate } from '../hevy';
import { unlinkTask } from '../taskLink';
import { useSportStore } from '../useSportStore';
import { exoById } from './catalog';
import { doneSets, editOf, newLive, toSession, useLive, type ExoRef, type Live, type Slot } from './live';
import { toWorkout, workoutIdOf } from './session';
import { deleteSession, routineById, saveSession, selectSessions, useGym } from './store';
import type { GymSession, Routine } from './types';
import { useSportUI } from './ui';

export const refOf = (ex: string): ExoRef => { const e = exoById(useGym.getState().items, ex); return { ex, name: e?.name ?? 'Exercice inconnu', mode: e?.mode ?? 'reps' }; };
const refs = (r: Routine | null) => r?.items.map(i => refOf(i.ex)) ?? [];
/** Le calendrier voit la modification tout de suite (sans attendre le prochain affichage) */
const publish = () => useSportStore.getState().setGym(selectSessions(useGym.getState().items).map(toWorkout));
export const sessionById = (id: string): GymSession | null => { const v = useGym.getState().items[`se:${id}`]; return v && !v.deleted ? (v.data as GymSession) : null; };

export function startSession(rt: string | null, type: GymSession['type']) {
  const routine = routineById(useGym.getState().items, rt);
  useLive.getState().start({ type, routine, refs: refs(routine) });
}
export function openPast(o: { type: GymSession['type']; start: string; end: string; rt: string | null } & Partial<Pick<Live, 'title' | 'note' | 'media' | 'kcal'>>) {
  const routine = routineById(useGym.getState().items, o.rt);
  useLive.getState().openDraft(newLive({ ...o, kind: 'past', routine, refs: refs(routine) }));
}
export function openEdit(id: string) { const s = sessionById(id); if (s) useLive.getState().openDraft(editOf(s)); }

/** Enregistre et ouvre la séance. false : rien à garder, ou trop longue */
export function finishSession(l: Live, end = l.kind === 'live' ? new Date().toISOString() : l.end!): boolean {
  if (!doneSets(l).length) return false;
  const before = l.kind === 'edit' ? sessionById(l.id) : null;
  try { saveSession(toSession(l, end)); } catch { notify('Séance trop longue pour être enregistrée'); return false; }
  publish();
  // Jour corrigé : la tâche de l'ancien jour se décoche, celle du nouveau se cochera toute seule
  if (before && toLocalDateStr(new Date(before.start)) !== toLocalDateStr(new Date(l.start))) unlinkTask(workoutIdOf(l), toLocalDateStr(new Date(before.start)));
  useLive.getState().drop(l.kind === 'live' ? 'live' : 'draft');
  notify(l.kind === 'edit' ? 'Séance corrigée' : 'Séance enregistrée', { Icon: Check });
  useSportUI.getState().openView(workoutIdOf(l));
  return true;
}
/** Abandonner : la séance part, mais « Annuler » la ramène quelques secondes */
export function giveUp(l: Live) {
  const slot: Slot = l.kind === 'live' ? 'live' : 'draft';
  useLive.getState().drop(slot);
  if (slot === 'live' && l.exos.length) notify('Séance abandonnée', { Icon: Trash2, undo: () => { if (!useLive.getState().live) useLive.setState({ live: l, open: 'live' }); } });
}
export function removeSession(id: string) {
  const s = sessionById(id);
  if (!s) return;
  const undo = deleteSession(id);
  publish();
  const relink = unlinkTask(workoutIdOf(s), workoutDate(toWorkout(s)));
  notify('Séance supprimée', { Icon: Trash2, undo: () => { relink(); undo(); publish(); } });
}
