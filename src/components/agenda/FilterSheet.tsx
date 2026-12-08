// Filtre de l'agenda par catégorie : on coche les catégories à afficher (rien de coché = tout).
// Toutes les catégories (par défaut ou de projet) se renomment et se suppriment ici.
import { useState } from 'react';
import type { TaskCategory } from '@/types';
import { IconPicker } from '@/components/task/IconPicker';
import { Check, Pencil, Trash2 } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { NO_CATEGORY } from '@/lib/categories';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import { BottomSheet } from '@/components/sport/BottomSheet';

export function FilterSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, updateSettings, tasks, updateTask } = useAppStore(useShallow(s => ({
    settings: s.settings, updateSettings: s.updateSettings, tasks: s.tasks, updateTask: s.updateTask,
  })));
  const [confirm, setConfirm] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const filter = settings.agendaFilter ?? [];
  const categories = settings.categories ?? [];
  const accent = settings.accentColor;

  const toggle = (id: string) => {
    const next = filter.includes(id) ? filter.filter(x => x !== id) : [...filter, id];
    void updateSettings({ agendaFilter: next });
  };
  const remove = async (id: string) => {
    if (confirm !== id) { setConfirm(id); return; }
    setConfirm(null);
    // Les tâches de cette catégorie passent « Sans catégorie » (elles gardent couleur et icône)
    for (const t of tasks.filter(x => x.categoryId === id)) await updateTask(t.id, { categoryId: undefined });
    await updateSettings({ categories: categories.filter(c => c.id !== id), agendaFilter: filter.filter(x => x !== id) });
  };
  const save = (id: string, patch: Partial<TaskCategory> | null) => {
    setEditing(null);
    if (!patch) return;
    void updateSettings({ categories: categories.map(c => (c.id === id ? { ...c, ...patch } : c)) });
  };
  const count = (id: string) => tasks.filter(t => (t.categoryId ?? NO_CATEGORY) === id && t.date !== null).length;

  const rows = [...categories.map(c => ({ ...c, custom: true })), { id: NO_CATEGORY, name: 'Sans catégorie', color: '#8E8E93', icon: 'Circle', custom: false }];

  return (
    <BottomSheet open={open} onClose={onClose} header={
      <div className="flex items-end justify-between px-5 pb-2">
        <div>
          <h2 className="text-[22px] font-bold" style={{ color: 'var(--text-primary)' }}>Filtrer l'agenda</h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {filter.length ? `${filter.length} catégorie${filter.length > 1 ? 's' : ''} affichée${filter.length > 1 ? 's' : ''}` : 'Tout est affiché'}
          </p>
        </div>
        {filter.length > 0 && (
          <button type="button" onClick={() => void updateSettings({ agendaFilter: [] })}
            className="rounded-xl px-3 py-2 text-sm font-semibold" style={{ backgroundColor: `${accent}26`, color: accent }}>
            Tout afficher
          </button>
        )}
      </div>
    }>
      <div className="space-y-1.5 px-5 pb-10 pt-1">
        {rows.map(c => {
          const on = filter.includes(c.id);
          return (
            <div key={c.id}>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => toggle(c.id)} aria-pressed={on}
                className="flex min-h-[50px] flex-1 items-center gap-3 rounded-2xl px-3 text-left"
                style={{ backgroundColor: on ? `${c.color}26` : 'var(--bg-secondary)', boxShadow: on ? `inset 0 0 0 1.5px ${c.color}` : 'none' }}>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ backgroundColor: `${c.color}2E` }}>
                  <DynamicIcon name={c.icon} size={16} color={c.color} />
                </span>
                <span className="flex-1 text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{c.name}</span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>{count(c.id) || ''}</span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full"
                  style={{ backgroundColor: on ? c.color : 'transparent', boxShadow: on ? 'none' : 'inset 0 0 0 2px var(--border-subtle)' }}>
                  {on && <Check size={14} strokeWidth={3} color="#FFFFFF" />}
                </span>
              </button>
              {c.custom && (
                <button type="button" onClick={() => { setConfirm(null); setEditing(editing === c.id ? null : c.id); }} aria-label={`Modifier la catégorie ${c.name}`}
                  className="flex h-[50px] items-center justify-center rounded-2xl px-3"
                  style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-secondary)' }}>
                  <Pencil size={16} />
                </button>
              )}
              {c.custom && (
                <button type="button" onClick={() => void remove(c.id)} aria-label={`Supprimer la catégorie ${c.name}`}
                  className="flex h-[50px] items-center justify-center rounded-2xl px-3 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--bg-secondary)', color: '#F27979' }}>
                  {confirm === c.id ? 'Supprimer ?' : <Trash2 size={16} />}
                </button>
              )}
            </div>
            {editing === c.id && <CategoryEditor cat={c} onDone={patch => save(c.id, patch)} />}
            </div>
          );
        })}
        <p className="px-1 pt-2 text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
          Rien de coché : toutes les tâches s'affichent. Une catégorie se crée depuis une tâche (Catégorie › Nouvelle), se modifie avec le crayon (nom, couleur, icône) et se supprime avec la corbeille (ses tâches passent « Sans catégorie »).
        </p>
      </div>
    </BottomSheet>
  );
}

const PALETTE = ['#F27979', '#F59E0B', '#EAB308', '#65A30D', '#10B981', '#3B82F6', '#A78BFA', '#EC4899', '#991B1B', '#94A3B8'];

/** Modifier une catégorie : nom, couleur et icône. Les tâches existantes gardent leur couleur. */
function CategoryEditor({ cat, onDone }: { cat: TaskCategory; onDone: (patch: Partial<TaskCategory> | null) => void }) {
  const [name, setName] = useState(cat.name);
  const [color, setColor] = useState(cat.color);
  const [icon, setIcon] = useState(cat.icon);
  return (
    <div className="mt-1.5 space-y-3 rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <input autoFocus value={name} onChange={e => setName(e.target.value)} aria-label="Nom de la catégorie"
        className="w-full rounded-xl px-3 py-2.5 text-[15px] font-semibold outline-none"
        style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)', boxShadow: `inset 0 0 0 1.5px ${color}` }} />
      <div className="flex flex-wrap gap-2">
        {PALETTE.map(col => (
          <button key={col} type="button" onClick={() => setColor(col)} aria-label={`Couleur ${col}`}
            className="h-8 w-8 rounded-full border-2" style={{ backgroundColor: col, borderColor: col === color ? '#FFFFFF' : 'transparent' }} />
        ))}
      </div>
      <IconPicker selectedIcon={icon} accentColor={color} onSelect={setIcon} />
      <div className="flex gap-2">
        <button type="button" onClick={() => onDone(null)} className="flex-1 rounded-xl py-2.5 text-sm font-semibold"
          style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}>Annuler</button>
        <button type="button" onClick={() => onDone(name.trim() ? { name: name.trim(), color, icon } : null)}
          className="flex-1 rounded-xl py-2.5 text-sm font-bold text-white" style={{ backgroundColor: color }}>Enregistrer</button>
      </div>
    </div>
  );
}
