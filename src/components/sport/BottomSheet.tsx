// Feuille qui monte du bas, même allure que la feuille de l'Agenda (coins arrondis, poignée).
// Se ferme en glissant la poignée vers le bas, ou en touchant le fond.
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';

export function BottomSheet({ open, onClose, children, header, height = '92dvh', z = 50, fixed = false, scroll = true }: {
  open: boolean; onClose: () => void; children: ReactNode; height?: string; z?: number;
  /** Hauteur toujours égale à height (le contenu défile dedans) au lieu de s'adapter au contenu */
  fixed?: boolean;
  /** false : le contenu gère lui-même son défilement (ex. pages qu'on fait glisser) */
  scroll?: boolean;
  /** En-tête (titre…) : on peut aussi le tirer vers le bas pour fermer */
  header?: ReactNode;
}) {
  const controls = useDragControls();
  // Rendu à la racine de la page : rien (défilement, barre d'onglets) ne peut la couper
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60" style={{ zIndex: z }}
            onClick={onClose}
          />
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 38 }}
            drag="y" dragListener={false} dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.9 }}
            onDragEnd={(_, info) => { if (info.offset.y > 110 || info.velocity.y > 600) onClose(); }}
            className="fixed bottom-0 left-0 right-0 mx-auto max-w-md flex flex-col overflow-hidden rounded-t-[28px]"
            style={{ backgroundColor: 'var(--bg-card)', maxHeight: height, height: fixed ? height : undefined, zIndex: z + 1 }}
            role="dialog"
          >
            {/* Poignée et en-tête : on les tire vers le bas pour fermer */}
            <div
              className="flex-shrink-0 cursor-grab"
              style={{ touchAction: 'none' }}
              onPointerDown={e => controls.start(e)}
            >
              <div className="flex justify-center pt-2.5 pb-3">
                <div className="h-1 w-10 rounded-full opacity-25" style={{ backgroundColor: 'var(--text-secondary)' }} />
              </div>
              {header}
            </div>
            <div className={scroll ? 'flex-1 overflow-y-auto scroll-touch pb-safe' : 'flex min-h-0 flex-1 flex-col overflow-hidden'}>{children}</div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
