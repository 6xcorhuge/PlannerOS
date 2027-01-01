// Barre d'actions posée en bas (appui long ou « ⋯ »), même allure que la sélection de l'Agenda.
import { createPortal } from 'react-dom';
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, type LucideIcon } from 'lucide-react';
import { LIFT, P } from './kit';

export interface Action { label: string; Icon: LucideIcon; run: () => void; red?: boolean; off?: boolean }

export function ActionBar({ title, actions, onClose, z = 70 }: { title: string | null; actions: Action[]; onClose: () => void; z?: number }) {
  const open = title !== null;
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="bar" className="fixed inset-0" style={{ zIndex: z }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <div className="absolute inset-0 bg-black/45" onClick={onClose} />
          <motion.div role="toolbar" aria-label={title} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} transition={{ duration: 0.2 }}
            className="absolute inset-x-0 bottom-0 flex justify-center px-3 pb-safe rail:left-[88px]">
            <div className="mb-4 w-full max-w-[28rem] rounded-3xl p-2 shadow-2xl" style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)' }}>
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Fermer" onClick={onClose} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full"><X size={20} style={P} /></button>
                <p className="min-w-0 flex-1 truncate text-[16px] font-bold" style={P}>{title}</p>
              </div>
              <div className="grid auto-cols-fr grid-flow-col gap-1">
                {actions.map(a => (
                  <button key={a.label} type="button" disabled={a.off} onClick={() => { onClose(); a.run(); }}
                    className="flex min-h-[58px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-center text-[13px] font-semibold leading-tight active:bg-[var(--tap)] disabled:opacity-35"
                    style={{ color: a.red ? 'var(--danger-ink)' : 'var(--text-primary)', ['--tap' as string]: LIFT.backgroundColor }}>
                    <a.Icon size={20} />{a.label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
