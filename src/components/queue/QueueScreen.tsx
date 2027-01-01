// Mode Focus sur la file, en plein écran : monte du bas, se referme en le tirant vers le bas.
import { AnimatePresence, motion } from 'framer-motion';
import { useShallow } from 'zustand/react/shallow';
import { useQueueStore } from '@/store/useQueueStore';
import { QueuePanel } from './QueuePanel';

export function QueueScreen() {
  const { open, closeQueue, onlyTaskId } = useQueueStore(useShallow(s => ({ open: s.open, closeQueue: s.closeQueue, onlyTaskId: s.onlyTaskId })));
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 31 }}
          className="fixed inset-0 z-[55]" role="dialog" aria-label="Focus">
          <QueuePanel onlyTaskId={onlyTaskId} onClose={closeQueue} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
