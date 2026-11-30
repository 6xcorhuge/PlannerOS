// Feuille du bas, style Foyerr (fond sombre chaud).
import type { ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

export function Sheet({ open, onClose, title, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[60] bg-black/60"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed inset-x-0 bottom-0 z-[61] mx-auto flex max-h-[88dvh] max-w-md flex-col rounded-t-3xl"
            style={{ background: 'linear-gradient(180deg, #2a1a10 0%, #140c07 100%)', borderTop: '1px solid #4a2e1a' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => { if (info.offset.y > 120 || info.velocity.y > 600) onClose(); }}
          >
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-white/20" />
            <div className="flex items-center justify-between px-5 pb-2 pt-3">
              <h2 className="text-lg font-bold text-[#f3e3d3]">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Fermer"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
                <X size={18} color="#d8c2ad" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+24px)]">{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
