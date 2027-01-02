// Choisir des exercices (plusieurs à la fois) pour une routine ou une séance. Rien trouvé : on crée le sien.
import { useState } from 'react';
import { Check, ChevronLeft } from 'lucide-react';
import { BottomSheet } from '../BottomSheet';
import { ExoForm, type ExoDraft } from './ExoForm';
import { ExoList, ExoRow } from './ExoList';
import { plural } from '@/sport/gym/calc';
import { Big, Round } from './ui';
import { P, S } from './kit';

export function ExoPicker({ open, already, single, title, onPick, onClose, z = 55 }: {
  open: boolean;
  /** Déjà dans la liste : signalés, mais on peut les reprendre (circuit, même exercice plus tard) */
  already: string[];
  /** Un seul choix (remplacer) : le toucher suffit */
  single?: boolean;
  /** Titre, à la place de « Remplacer par » */
  title?: string;
  onPick: (ids: string[]) => void; onClose: () => void; z?: number;
}) {
  return (
    <BottomSheet open={open} onClose={onClose} z={z} scroll={false}>
      <Picker already={already} single={single} title={title} onPick={onPick} onClose={onClose} z={z} />
    </BottomSheet>
  );
}

function Picker({ already, single, title, onPick, onClose, z }: { already: string[]; single?: boolean; title?: string; onPick: (ids: string[]) => void; onClose: () => void; z: number }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [creating, setCreating] = useState<ExoDraft | null>(null);
  const pick = (ids: string[]) => { onPick(ids); onClose(); };
  const toggle = (id: string) => {
    if (single) pick([id]); else setChosen(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id]));
  };
  return (
    <>
      <div className="flex flex-shrink-0 items-center px-4 pb-3">
        <Round label="Retour" Icon={ChevronLeft} onClick={onClose} />
        <h2 className="flex-1 truncate pr-11 text-center text-[20px] font-bold" style={P}>{title ?? (single ? 'Remplacer par' : 'Exercices')}</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-touch px-4 pb-4">
        <ExoList
          row={e => {
            const there = already.includes(e.id), on = chosen.includes(e.id);
            return (
              <div>
                <ExoRow exo={e} pressed={on} label={there ? `${e.name}, déjà ajouté` : e.name} onTap={() => toggle(e.id)} right={single ? null : (<>
                  {there && <span className="flex-shrink-0 text-[13px]" style={S}>Déjà ajouté</span>}
                  <span className="flex h-[26px] w-[26px] flex-shrink-0 items-center justify-center rounded-full"
                    style={on ? { backgroundColor: 'var(--accent-color)', color: 'var(--on-accent)' } : { boxShadow: 'inset 0 0 0 2px var(--text-secondary)' }}>
                    {on && <Check size={16} strokeWidth={3} />}
                  </span>
                </>)} />
              </div>
            );
          }}
          none={(text, filter) => <NoExo text={text} filter={filter} onCreate={() => setCreating({ name: text })} />}
        />
      </div>
      {!single && (
        <div className="flex-shrink-0 px-4 pb-safe"><div className="pb-3 pt-2">
          <Big disabled={!chosen.length} onClick={() => pick(chosen)}>{chosen.length ? `Ajouter ${plural(chosen.length, 'exercice')}` : 'Ajouter'}</Big>
        </div></div>
      )}
      <ExoForm draft={creating} z={z + 5} onClose={() => setCreating(null)} onSaved={id => (single ? pick([id]) : pick([...chosen, id]))} />
    </>
  );
}

/** Rien trouvé : créer l'exercice, avec le nom déjà rempli */
export function NoExo({ text, filter, onCreate }: { text: string; filter: string; onCreate: () => void }) {
  if (!text) return <p className="px-6 py-12 text-center text-[15px]" style={S}>{filter === 'fav' ? 'Touche l’étoile d’un exercice pour le retrouver ici.' : 'Aucun exercice.'}</p>;
  return (
    <div className="px-3 pt-12 text-center">
      <p className="text-[17px] font-bold" style={P}>Aucun exercice trouvé</p>
      <p className="mb-5 mt-1 text-[15px]" style={S}>Tu peux l’ajouter à ta liste.</p>
      <Big onClick={onCreate}><span className="truncate">Créer « {text} »</span></Big>
    </div>
  );
}
