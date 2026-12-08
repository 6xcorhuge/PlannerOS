// Choix de la catégorie d'une tâche : une rangée de pastilles qui défile, et « + Nouvelle »
// pour créer une catégorie de projet (elle prend la couleur et l'icône choisies pour la tâche).
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Check } from 'lucide-react';
import type { TaskCategory } from '@/types';
import { DynamicIcon } from '@/components/common/DynamicIcon';

export function CategoryPicker({ categories, selected, accent, onSelect, onCreate }: {
  categories: TaskCategory[];
  selected?: string;
  accent: string;
  onSelect: (cat: TaskCategory | null) => void;
  onCreate: (name: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const create = () => {
    const n = name.trim();
    if (n) onCreate(n);
    setName('');
    setCreating(false);
  };
  return (
    <div>
      <h4 className="mb-2.5 text-xs font-semibold uppercase" style={{ color: 'var(--text-secondary)' }}>Catégorie</h4>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 scroll-touch" style={{ scrollbarWidth: 'none' }}>
        {categories.map(c => {
          const on = c.id === selected;
          return (
            <motion.button key={c.id} type="button" whileTap={{ scale: 0.92 }}
              onClick={() => onSelect(on ? null : c)} aria-pressed={on}
              className="flex flex-shrink-0 items-center gap-1.5 rounded-full py-2 pl-2.5 pr-3.5 text-sm font-semibold"
              style={{ backgroundColor: on ? c.color : 'var(--bg-secondary)', color: on ? '#FFFFFF' : 'var(--text-primary)' }}>
              <DynamicIcon name={c.icon} size={15} color={on ? '#FFFFFF' : c.color} />
              {c.name}
            </motion.button>
          );
        })}
        {creating ? (
          <div className="flex flex-shrink-0 items-center gap-1 rounded-full py-1 pl-3.5 pr-1" style={{ backgroundColor: 'var(--bg-secondary)', boxShadow: `inset 0 0 0 1.5px ${accent}` }}>
            <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="Nom du projet"
              onKeyDown={e => { if (e.key === 'Enter') create(); if (e.key === 'Escape') setCreating(false); }}
              onBlur={() => { if (!name.trim()) setCreating(false); }}
              className="w-32 bg-transparent text-sm outline-none" style={{ color: 'var(--text-primary)' }} aria-label="Nom de la nouvelle catégorie" />
            <button type="button" onMouseDown={e => e.preventDefault()} onClick={create} aria-label="Créer la catégorie"
              className="flex h-7 w-7 items-center justify-center rounded-full" style={{ backgroundColor: accent }}>
              <Check size={15} color="#FFFFFF" strokeWidth={3} />
            </button>
          </div>
        ) : (
          <motion.button type="button" whileTap={{ scale: 0.92 }} onClick={() => setCreating(true)}
            className="flex flex-shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold"
            style={{ border: '1.5px dashed var(--border-subtle)', color: 'var(--text-secondary)' }}>
            <Plus size={15} /> Nouvelle
          </motion.button>
        )}
      </div>
    </div>
  );
}
