// Réponses de l'app à un geste (« Tâche supprimée », « Ajoutée à la file »…) : une seule à la fois, affichée par <Notices />.
// Ce que l'app envoie d'elle-même (rappels) passe par ReminderCenter, en haut de l'écran.
import { create } from 'zustand';
import type { LucideIcon } from 'lucide-react';

export interface Notice {
  id: number;
  text: string;
  Icon?: LucideIcon;
  /** Affiche la flèche « Annuler » et le temps qu'il reste pour la toucher */
  undo?: () => unknown;
  action?: { label: string; run: () => void };
  ms: number;
}
interface NoticeState {
  item: Notice | null;
  /** Change à chaque ajout ou retrait de la file : l'icône de la file réagit dans la barre de l'agenda */
  queueHit: number;
  /** Feuilles ouvertes (BottomSheet) : elles cachent la barre du bas */
  sheets: number;
  clear: () => void;
}
let seq = 0;
export const useNotice = create<NoticeState>(set => ({ item: null, queueHit: 0, sheets: 0, clear: () => set({ item: null }) }));

export function notify(text: string, o: { Icon?: LucideIcon; undo?: () => unknown; action?: Notice['action']; queue?: boolean } = {}): void {
  const { queue, ...rest } = o;
  // Le temps de lire : plus long quand il y a quelque chose à toucher ou une vraie phrase
  const ms = rest.undo || rest.action ? 7000 : text.length > 40 ? 5000 : 3500;
  useNotice.setState(s => ({ item: { id: ++seq, text, ms, ...rest }, queueHit: queue ? s.queueHit + 1 : s.queueHit }));
}
