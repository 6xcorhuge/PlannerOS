// La file : la micro-tâche en cours (grande, avec son chrono), puis les suivantes qu'on réordonne au doigt.
// Sert en plein écran (iPhone, iPad en portrait) et en volet de droite dans la boîte (iPad en paysage).
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, Reorder, useDragControls } from 'framer-motion';
import { Check, ChevronsUp, CornerDownRight, GripVertical, ListEnd, MoreHorizontal, Pause, Play, Plus, SkipForward } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useQueueStore } from '@/store/useQueueStore';
import { useHaptics } from '@/hooks/useHaptics';
import { playCompletionSound } from '@/lib/audio';
import { DynamicIcon } from '@/components/common/DynamicIcon';
import { generateId, toLocalDateStr } from '@/lib/dateUtils';
import { fmtMs, listsOf, progressOf, queueOf, rankFor, reorderUpdates, type QueueItem } from '@/lib/queue';
import type { SubTask, TaskItem } from '@/types';

type Where = 'now' | 'next' | 'end';
const nowMs = () => Date.now();
const WHERE: [Where, string][] = [['now', 'Maintenant'], ['next', 'Juste après'], ['end', 'À la fin']];

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function QueuePanel({ onlyTaskId }: { onlyTaskId?: string | null }) {
  const { tasks, settings, updateTask, toggleTaskComplete, openCreateModal } = useAppStore(useShallow(s => ({
    tasks: s.tasks, settings: s.settings, updateTask: s.updateTask, toggleTaskComplete: s.toggleTaskComplete, openCreateModal: s.openCreateModal,
  })));
  const { filter, setFilter, run, setRun } = useQueueStore(useShallow(s => ({ filter: s.filter, setFilter: s.setFilter, run: s.run, setRun: s.setRun })));
  const { vibrateLight, vibrateMedium, vibrateSuccess } = useHaptics();
  const accent = settings.accentColor;
  const today = toLocalDateStr();

  // Listes de la file (ou la seule tâche lancée depuis l'agenda)
  const lists = useMemo(() => {
    if (onlyTaskId) { const t = tasks.find(x => x.id === onlyTaskId); return t ? [t] : []; }
    return listsOf(tasks, today);
  }, [tasks, today, onlyTaskId]);
  const full = useMemo(() => queueOf(lists), [lists]);
  const active = filter && lists.some(l => l.id === filter) ? filter : null;
  const items = useMemo(() => (active ? full.filter(x => x.task.id === active) : full), [full, active]);
  const current = items[0] ?? null;

  // Suivantes : ordre local pendant le glisser, enregistré au lâcher
  const itemsKey = items.map(x => x.sub.id).join();
  const [restState, setRestState] = useState({ key: itemsKey, list: items.slice(1) });
  if (restState.key !== itemsKey) setRestState({ key: itemsKey, list: items.slice(1) });
  const rest = restState.list;
  const setRest = (list: QueueItem[]) => setRestState({ key: itemsKey, list });

  // Chrono (heure réelle)
  const [now, setNow] = useState(nowMs);
  useEffect(() => { if (!run) return; const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [run]);

  const writeSubs = (taskId: string, subs: SubTask[], extra: Partial<TaskItem> = {}) => updateTask(taskId, { subtasks: subs, ...extra });
  const addTime = async (r: NonNullable<typeof run>) => {
    const t = tasks.find(x => x.id === r.taskId);
    if (!t) return;
    const ms = Math.max(0, Date.now() - r.startedAt);
    await writeSubs(t.id, t.subtasks.map(s => (s.id === r.subId ? { ...s, timeMs: (s.timeMs ?? 0) + ms } : s)));
  };
  // La tâche en cours a changé (réordonnée, filtre) : le temps passé reste à l'ancienne, le chrono suit la nouvelle
  useEffect(() => {
    if (!run || !current || run.subId === current.sub.id) return;
    void addTime(run);
    setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.sub.id]);

  const running = !!run && run.subId === current?.sub.id;
  // L'heure affichée peut avoir 1 s de retard sur un chrono qui vient de (re)partir : jamais de temps négatif
  const elapsed = (current?.sub.timeMs ?? 0) + (running && run ? Math.max(0, now - run.startedAt) : 0);

  const toggleRun = async () => {
    if (!current) return;
    vibrateLight();
    if (running && run) { await addTime(run); setRun(null); }
    else setRun({ subId: current.sub.id, taskId: current.task.id, startedAt: Date.now() });
  };

  // Annuler le dernier « Terminé »
  const [undo, setUndo] = useState<{ task: TaskItem; label: string } | null>(null);
  useEffect(() => { if (!undo) return; const id = window.setTimeout(() => setUndo(null), 6000); return () => window.clearTimeout(id); }, [undo]);

  const done = async () => {
    if (!current) return;
    const { task, sub } = current;
    const before = task;
    vibrateSuccess();
    if (settings.soundEnabled) playCompletionSound(settings.soundPreset);
    const extra = running && run ? Math.max(0, Date.now() - run.startedAt) : 0;
    const subs = task.subtasks.map(s => (s.id === sub.id ? { ...s, completed: true, doneAt: Date.now(), timeMs: (s.timeMs ?? 0) + extra } : s));
    await writeSubs(task.id, subs);
    const next = items[1];
    setRun(running && next ? { subId: next.sub.id, taskId: next.task.id, startedAt: Date.now() } : null);
    // Liste bouclée : la tâche est faite
    const allDone = subs.every(s => s.completed);
    if (allDone) await toggleTaskComplete(task.id, task.date ?? today);
    setUndo({ task: before, label: allDone ? `« ${task.title} » terminée` : `${sub.title} : faite` });
  };
  const undoDone = async () => {
    if (!undo) return;
    const t = undo.task;
    const cur = tasks.find(x => x.id === t.id);
    if (cur?.completed && !t.completed) await toggleTaskComplete(t.id, t.date ?? today);
    await writeSubs(t.id, t.subtasks);
    setUndo(null);
  };

  const save = async (updates: Map<string, SubTask[]>) => { for (const [id, subs] of updates) await writeSubs(id, subs); };
  const move = (subId: string, where: Where) => {
    vibrateMedium(); setMenu(null);
    // Nouvel ordre de la vue affichée, puis rangs redistribués sans bousculer les autres listes
    const order = items.filter(x => x.sub.id !== subId);
    const me = items.find(x => x.sub.id === subId);
    if (!me) return;
    order.splice(where === 'now' ? 0 : where === 'next' ? Math.min(1, order.length) : order.length, 0, me);
    void save(reorderUpdates(full, order));
    // Elle devient la tâche en cours : on remonte la voir
    if (where === 'now') rootRef.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const commitOrder = () => {
    if (!current) return;
    const subset = [current, ...rest];
    if (subset.map(x => x.sub.id).join() === items.map(x => x.sub.id).join()) return;
    void save(reorderUpdates(full, subset));
  };
  const [menu, setMenu] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Ajouter une micro-tâche
  const [draft, setDraft] = useState('');
  const [where, setWhere] = useState<Where>('end');
  const target = lists.find(l => l.id === (active ?? current?.task.id)) ?? lists[0];
  const add = async () => {
    const title = draft.trim();
    if (!title || !target) return;
    vibrateLight();
    const base = active ? full.filter(x => x.task.id === active) : full;
    const sub: SubTask = { id: generateId(), title, completed: false, rank: rankFor(base.length ? base : full, where) };
    await writeSubs(target.id, [...target.subtasks, sub]);
    setDraft('');
  };

  const listDone = lists.reduce((a, l) => a + progressOf(l).done, 0);
  const listTotal = lists.reduce((a, l) => a + progressOf(l).total, 0);

  if (!lists.length) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <ListEnd size={44} style={{ color: accent }} />
        <p className="text-[18px] font-bold" style={{ color: 'var(--text-primary)' }}>La file est vide</p>
        <p className="text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Crée une tâche avec des étapes, sans date : chaque étape rejoint la file. Tu n'as plus qu'à les enchaîner, une à la fois.
        </p>
        <button type="button" onClick={() => openCreateModal({ date: null, startTime: null })} className="mt-1 rounded-full px-4 py-2 text-[15px] font-semibold text-white" style={{ backgroundColor: accent }}>
          Nouvelle liste
        </button>
      </div>
    );
  }

  return (
    <div ref={rootRef} className="space-y-4">
      {/* Filtre : toute la file ou une liste (les autres attendent à leur place) */}
      {!onlyTaskId && lists.length > 1 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" data-own-swipe>
          {[null, ...lists.map(l => l.id)].map(id => {
            const l = lists.find(x => x.id === id);
            const on = active === id;
            return (
              <button key={id ?? 'all'} type="button" onClick={() => { vibrateLight(); setFilter(id); }}
                className="flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[14px] font-semibold"
                style={{ backgroundColor: on ? (l?.color ?? accent) : 'var(--bg-secondary)', color: on ? '#fff' : 'var(--text-primary)' }}>
                {l && <DynamicIcon name={l.icon} size={14} color={on ? '#fff' : l.color} />}
                <span className="max-w-[160px] truncate">{l ? l.title : 'Toute la file'}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Piste : ce qui est fait, la tâche en cours, les suivantes */}
      <div className="flex items-center gap-2 px-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden" aria-hidden>
          {items.slice(0, 14).map((x, i) => (
            <span key={x.sub.id} className="flex-shrink-0 rounded-full" style={{ width: i === 0 ? 14 : 8, height: i === 0 ? 14 : 8, backgroundColor: x.task.color, opacity: i === 0 ? 1 : 0.45, boxShadow: i === 0 ? `0 0 0 3px ${x.task.color}44` : 'none' }} />
          ))}
        </div>
        <span className="flex-shrink-0 text-[13px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{listDone}/{listTotal} faites</span>
      </div>

      {/* Tâche en cours */}
      {current ? (
        <div className="rounded-3xl p-5" style={{ backgroundColor: 'var(--bg-card)', border: `1px solid ${current.task.color}55` }}>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: current.task.color }}>
            <DynamicIcon name={current.task.icon} size={14} color={current.task.color} />
            <span className="truncate">{current.task.title}</span>
            <span className="ml-auto flex-shrink-0 tabular-nums" style={{ color: 'var(--text-secondary)' }}>{progressOf(current.task).done + 1}/{progressOf(current.task).total}</span>
          </p>
          <p className="mt-2 text-[24px] font-bold leading-tight" style={{ color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{current.sub.title}</p>
          <p className="mt-3 text-[40px] font-bold leading-none tabular-nums" style={{ color: running ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{clock(elapsed)}</p>
          <div className="mt-5 flex items-center gap-3">
            <button type="button" onClick={() => void toggleRun()} aria-label={running ? 'Pause' : 'Lancer le chrono'}
              className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
              {running ? <Pause size={24} /> : <Play size={24} />}
            </button>
            <button type="button" onClick={() => void done()} className="flex h-14 flex-1 items-center justify-center gap-2 rounded-full text-[18px] font-bold text-white" style={{ backgroundColor: accent }}>
              <Check size={22} strokeWidth={3} /> Terminé
            </button>
            <button type="button" onClick={() => move(current.sub.id, 'end')} aria-label="Plus tard (à la fin de la file)"
              className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
              <SkipForward size={22} />
            </button>
          </div>
        </div>
      ) : (
        <p className="py-6 text-center text-[16px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Tout est fait ici 🎉</p>
      )}

      {/* Ensuite : glisser la poignée pour réordonner ; ⋯ pour Maintenant / Juste après / À la fin */}
      {rest.length > 0 && (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold uppercase" style={{ color: 'var(--text-secondary)' }}>Ensuite · {rest.length}</p>
          <Reorder.Group axis="y" values={rest} onReorder={setRest} className="space-y-2">
            {rest.map(x => (
              <Row key={x.sub.id} x={x} onDrop={commitOrder} showList={!active && lists.length > 1}
                menuOpen={menu === x.sub.id} onMenu={() => setMenu(m => (m === x.sub.id ? null : x.sub.id))} onMove={w => move(x.sub.id, w)} />
            ))}
          </Reorder.Group>
        </div>
      )}

      {/* Ajouter une micro-tâche, avec sa place dans la file */}
      {target && (
        <div className="rounded-2xl p-3" style={{ backgroundColor: 'var(--bg-card)' }}>
          <div className="flex items-center gap-2">
            <Plus size={18} style={{ color: 'var(--text-secondary)' }} />
            <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void add(); }}
              placeholder={`Ajouter à « ${target.title} »`} aria-label="Nouvelle micro-tâche"
              className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" style={{ color: 'var(--text-primary)' }} />
            {draft.trim() && <button type="button" onClick={() => void add()} className="rounded-full px-3 py-1 text-[14px] font-bold text-white" style={{ backgroundColor: accent }}>Ajouter</button>}
          </div>
          {draft.trim() && (
            <div className="mt-2 flex gap-1.5 pl-7">
              {WHERE.map(([w, label]) => (
                <button key={w} type="button" onClick={() => setWhere(w)} className="rounded-full px-2.5 py-1 text-[13px] font-semibold"
                  style={{ backgroundColor: where === w ? `${accent}26` : 'var(--bg-secondary)', color: where === w ? accent : 'var(--text-secondary)' }}>{label}</button>
              ))}
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {undo && (
          <motion.div key={undo.label} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} role="status"
            className="fixed inset-x-4 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 shadow-xl"
            style={{ bottom: 'calc(env(safe-area-inset-bottom) + 96px)', backgroundColor: '#2C2C2E' }}>
            <span className="min-w-0 flex-1 truncate text-sm text-white">{undo.label}</span>
            <button type="button" onClick={() => void undoDone()} className="text-sm font-bold" style={{ color: accent }}>Annuler</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Row({ x, onDrop, showList, menuOpen, onMenu, onMove }: {
  x: QueueItem; onDrop: () => void; showList: boolean; menuOpen: boolean; onMenu: () => void; onMove: (w: Where) => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={x} dragListener={false} dragControls={controls} onDragEnd={onDrop} className="list-none"
      style={{ position: 'relative' }} whileDrag={{ scale: 1.02, boxShadow: '0 8px 24px rgba(0,0,0,.35)' }}>
      <div className="rounded-2xl" style={{ backgroundColor: 'var(--bg-card)' }}>
        <div className="flex items-center gap-2 py-2.5 pl-1 pr-2">
          {/* Poignée : on appuie et on glisse (le reste de la ligne laisse défiler la page) */}
          <span onPointerDown={e => { e.preventDefault(); controls.start(e); }} className="flex h-10 w-9 flex-shrink-0 cursor-grab items-center justify-center"
            style={{ touchAction: 'none', color: 'var(--text-secondary)' }} aria-label="Déplacer" role="button">
            <GripVertical size={18} />
          </span>
          <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: x.task.color }} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>{x.sub.title}</span>
            {showList && <span className="block truncate text-[12px]" style={{ color: 'var(--text-secondary)' }}>{x.task.title}</span>}
          </span>
          {(x.sub.timeMs ?? 0) > 0 && <span className="flex-shrink-0 text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{fmtMs(x.sub.timeMs ?? 0)}</span>}
          <button type="button" onClick={onMenu} aria-label="Déplacer dans la file" className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
            style={{ backgroundColor: menuOpen ? 'var(--bg-secondary)' : 'transparent', color: 'var(--text-secondary)' }}>
            <MoreHorizontal size={18} />
          </button>
        </div>
        {menuOpen && (
          <div className="flex gap-1.5 px-3 pb-2.5">
            {([['now', 'Maintenant', ChevronsUp], ['next', 'Juste après', CornerDownRight], ['end', 'À la fin', ListEnd]] as const).map(([w, label, Icon]) => (
              <button key={w} type="button" onClick={() => onMove(w)} className="flex flex-1 items-center justify-center gap-1 rounded-xl py-2 text-[13px] font-semibold"
                style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </Reorder.Item>
  );
}
