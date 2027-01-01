// Liste des exercices avec recherche et filtres : la même dans Carnet › Exercices et dans l'ajout à une routine.
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { selectFavorites, useGym } from '@/sport/gym/store';
import { allExos, searchExos } from '@/sport/gym/catalog';
import { ZONES, type Exo, type Zone } from '@/sport/gym/types';
import { Chip, ExoImage, P, S, SearchField, SOFT } from './ui';

type Filter = 'all' | 'fav' | Zone;
const FILTERS: [Filter, string][] = [['all', 'Tous'], ['fav', 'Favoris'], ...ZONES.map(z => [z, z] as [Filter, string])];
export const zoneLabel = (e: Exo) => e.zone ?? 'Corps entier';

export function ExoRow({ exo, right, onTap, pressed, label }: { exo: Exo; right?: ReactNode; onTap: () => void; pressed?: boolean; label?: string }) {
  return (
    <div className="flex min-h-[64px] items-center gap-3 px-3">
      <button type="button" onClick={onTap} aria-pressed={pressed} aria-label={label} className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 text-left">
        <ExoImage exo={exo} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] font-semibold leading-tight" style={P}>{exo.name}</span>
          <span className="mt-0.5 block truncate text-[13px]" style={S}>{zoneLabel(exo)}</span>
        </span>
        {pressed !== undefined && right}
      </button>
      {pressed === undefined && right}
    </div>
  );
}

export function ExoList({ row, none, bg = SOFT }: {
  row: (e: Exo) => ReactNode;
  /** Rien trouvé : texte cherché (vide : le filtre ne donne rien) */
  none: (text: string, filter: string) => ReactNode;
  bg?: { backgroundColor: string };
}) {
  const items = useGym(s => s.items);
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const wanted = useDeferredValue(text);
  const all = useMemo(() => allExos(items), [items]);
  const favs = selectFavorites(items);
  const list = useMemo(() => searchExos(
    filter === 'all' ? all : all.filter(e => (filter === 'fav' ? favs.has(e.id) : e.zone === filter)), wanted), [all, favs, filter, wanted]);
  return (
    <>
      <SearchField value={text} onChange={setText} bg={bg} />
      <div data-own-swipe className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label="Filtrer">
        {FILTERS.map(([id, label]) => <Chip key={id} on={filter === id} bg={bg} onClick={() => setFilter(id)}>{label}</Chip>)}
      </div>
      <div className="mt-2">
        {/* Lignes hors de l'écran : le navigateur ne les dessine pas (398 exercices) */}
        {list.map(e => <div key={e.id} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 64px' }}>{row(e)}</div>)}
        {!list.length && none(wanted.trim(), filter)}
      </div>
    </>
  );
}
