// Focus sur la file : relie le moteur (useFocusQueue) à l'écran (FocusStage).
// Sert en plein écran, et en volet de droite dans la boîte (iPad en paysage : pas de fermeture, rien ne démarre seul).
import { ListEnd, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { fmtMs } from '@/lib/queue';
import type { Pomodoro } from '@/store/useQueueStore';
import { FocusStage, type TimerOption } from '@/components/focus/FocusStage';
import { QueueSheet } from '@/components/focus/QueueSheet';
import { useFocusQueue } from '@/components/focus/useFocusQueue';

const POMOS: Pomodoro[] = [{ work: 25, rest: 5 }, { work: 50, rest: 10 }, { work: 90, rest: 15 }];

export function QueuePanel({ onlyTaskId, onClose }: { onlyTaskId?: string | null; onClose?: () => void }) {
  const q = useFocusQueue(onlyTaskId, !!onClose);
  const openCreateModal = useAppStore(s => s.openCreateModal);
  const quit = onClose && (() => { void q.leave(); onClose(); });

  if (!q.nodes.length) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center gap-4 px-10 text-center" style={{ backgroundColor: 'var(--bg-app)' }}>
        <ListEnd size={44} style={{ color: 'var(--text-secondary)' }} aria-hidden />
        <h1 className="text-[28px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>La file est vide</h1>
        <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>Dans la Boîte, glisse une tâche vers la droite.</p>
        <button type="button" onClick={() => { quit?.(); openCreateModal({ date: null, startTime: null }); }} className="mt-1 h-12 rounded-full px-6 text-[17px] font-semibold text-[color:var(--on-accent)]" style={{ backgroundColor: 'var(--accent-color)' }}>Nouvelle tâche</button>
        {quit && <button type="button" onClick={quit} aria-label="Fermer le Focus" className="absolute left-1/2 -ml-[26px] h-[52px] w-[52px]" style={{ bottom: 'var(--bar-bottom)', color: 'var(--text-primary)' }}><span className="glass flex h-full w-full items-center justify-center rounded-full"><X size={23} strokeWidth={1.9} /></span></button>}
      </div>
    );
  }

  const ended = !q.current;
  const resting = q.mode === 'pomodoro' && q.pomoState?.phase === 'rest';
  const total = q.blocTask ? q.blocTask.durationMinutes * 60000 : 1;
  const time = q.mode === 'bloc' ? (q.blocOn ? Math.abs(q.blocLeft) : total) : q.mode === 'pomodoro' ? q.phaseLeft : q.stepMs;
  // Chrono : un tour d'anneau par heure, comme l'aiguille des minutes
  const progress = q.mode === 'bloc' ? (q.blocOn ? Math.min(1, Math.max(0, 1 - q.blocLeft / total)) : 0) : q.mode === 'pomodoro' ? 1 - q.phaseLeft / q.phaseTotal : (q.stepMs % 3600000) / 3600000;
  const doneNodes = q.nodes.filter(n => n.done);
  const spent = doneNodes.reduce((a, n) => a + (n.sub.timeMs ?? 0), 0);

  const timers: TimerOption[] = [
    ...(q.blocTask && q.remainingOk ? [{ key: 'reste', name: 'Temps restant', value: `${q.blocMinutesLeft} min`, on: q.mode === 'bloc' && q.bloc?.kind === 'remaining', run: () => void q.pick('remaining') }] : []),
    ...(q.blocTask ? [{ key: 'complet', name: 'Durée complète', value: `${q.blocTask.durationMinutes} min`, on: q.mode === 'bloc' && q.bloc?.kind === 'full', run: () => void q.pick('full') }] : []),
    { key: 'chrono', name: 'Chrono', on: q.mode === 'chrono', run: () => void q.pick('chrono') },
    { key: 'pomodoro', name: 'Pomodoro', value: `${q.pomo.work} / ${q.pomo.rest}`, on: q.mode === 'pomodoro', run: () => void q.pick('pomodoro') },
  ];
  const chips = q.mode === 'pomodoro' ? POMOS.map(x => ({ key: `${x.work}`, name: `${x.work} / ${x.rest}`, on: x.work === q.pomo.work, run: () => void q.pick('pomodoro', x) })) : undefined;

  return (
    <FocusStage
      nodes={q.nodes.map(n => ({ id: n.sub.id, title: n.sub.title, label: n.sub.solo ? undefined : n.task.title, icon: n.task.icon, color: n.task.color, done: n.done }))}
      center={ended ? q.nodes.length - 1 : doneNodes.length} ended={ended}
      title={ended ? 'Tout est fait' : undefined}
      label={ended ? [`${doneNodes.length} étape${doneNodes.length > 1 ? 's' : ''}`, ...(spent >= 60000 ? [fmtMs(spent)] : [])].join(' · ') : resting ? 'Repos' : undefined}
      timeMs={time} over={q.mode === 'bloc' && q.blocOn && q.blocLeft < 0} progress={progress} running={q.running} resting={resting} filling={q.filling}
      onToggle={() => void q.startStop()} onDone={() => void q.done()} onLater={q.items.length > 1 ? () => q.move(q.current!.sub.id, 'end') : undefined}
      onUndo={q.undo ? () => void q.undoLast() : null}
      onNow={id => q.move(id, 'now')} onUncheck={id => { const n = q.nodes.find(x => x.sub.id === id); if (n) void q.uncheck(n.task, id); }}
      timers={timers} chips={chips} onRestart={() => void q.restart()}
      sheet={() => <QueueSheet q={q} filters={!onlyTaskId} />} onClose={quit}
    />
  );
}
