// Images des exercices d'une routine, sur une ligne ; ce qui dépasse devient « + 3 ».
import type { RoutineItem } from '@/sport/gym/types';
import { ExoImage } from './ui';
import { S, useExoOf } from './kit';

export function ExoStrip({ items, max = 7 }: { items: Pick<RoutineItem, 'ex'>[]; max?: number }) {
  const exoOf = useExoOf();
  const shown = items.length > max ? items.slice(0, max - 1) : items;
  return (
    <span className="flex gap-1.5" aria-hidden>
      {shown.map((x, i) => <ExoImage key={i} exo={exoOf(x.ex, '?')} size={41} />)}
      {shown.length < items.length && <span className="flex h-[41px] w-[41px] items-center justify-center text-[14px] font-bold" style={S}>+ {items.length - shown.length}</span>}
    </span>
  );
}
