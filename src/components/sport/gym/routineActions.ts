// Dupliquer, partager, supprimer une routine : les mêmes depuis l'appui long et depuis « ⋯ ».
import { Copy, Share, Trash2 } from 'lucide-react';
import { notify } from '@/lib/notice';
import { deleteRoutine, duplicateRoutine } from '@/sport/gym/store';
import { shareRoutine } from '@/sport/gym/share';
import type { Routine } from '@/sport/gym/types';
import type { Action } from './ActionBar';

export function removeRoutine(r: Routine) { notify(`« ${r.name} » supprimée`, { Icon: Trash2, undo: deleteRoutine(r.id) }); }
export function routineActions(get: () => Routine, after?: () => void): Action[] {
  return [
    { label: 'Dupliquer', Icon: Copy, run: () => { const c = duplicateRoutine(get()); after?.(); notify(`« ${c.name} » créée`, { Icon: Copy }); } },
    {
      label: 'Partager', Icon: Share, run: () => void shareRoutine(get()).then(r => {
        if (r === 'copied') notify('Lien copié', { Icon: Copy });
        if (r === 'error') notify('Partage impossible', { Icon: Share });
        if (r === 'toolong') notify('Routine trop longue pour un lien', { Icon: Share });
      }),
    },
    { label: 'Supprimer', Icon: Trash2, red: true, run: () => { const r = get(); after?.(); removeRoutine(r); } },
  ];
}
