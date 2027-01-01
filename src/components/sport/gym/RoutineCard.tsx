// Routine du jour dans la fiche d'une tâche de l'Agenda : nom, total, images ; un toucher ouvre son détail.
import { ChevronRight } from 'lucide-react';
import type { Routine } from '@/sport/gym/types';
import { ExoStrip } from './ExoStrip';
import { routineTotal } from './routineText';
import { P, S, SOFT } from './kit';

export function RoutineCard({ routine, onOpen }: { routine: Routine; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="mt-4 block w-full rounded-3xl p-4 text-left" style={SOFT}>
      <span className="mb-2.5 flex items-center gap-2">
        <span className="min-w-0 flex-1"><span className="block truncate text-[18px] font-bold leading-tight" style={P}>{routine.name}</span><span className="text-[14px]" style={S}>{routineTotal(routine.items)}</span></span>
        <ChevronRight size={18} style={S} className="flex-shrink-0" />
      </span>
      <ExoStrip items={routine.items} />
    </button>
  );
}
