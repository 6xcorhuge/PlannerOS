// Écran du Focus (file, tâche seule, volet iPad) : une étape en grand, son temps dans un anneau posé sur la piste.
// L'anneau est la bulle du moment : terminer la réduit en petite bulle à gauche pendant que la suivante grandit.
// Tout suit le doigt : la piste (sur le côté), la file (vers le haut), la fermeture (vers le bas).
// Trois valeurs animées pilotent l'ensemble : `pos` (place sur la piste), `sheet` (file, 0 → 1), `drop` (fermeture).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, useVelocity, type MotionValue, type PanInfo, type Transition } from 'framer-motion';
import { Check, ListVideo, Play, RotateCcw, Timer, Undo2, X } from 'lucide-react';
import { ink, onColor } from '@/lib/contrast';
import { useHaptics } from '@/hooks/useHaptics';
import { DynamicIcon } from '@/components/common/DynamicIcon';

export interface StageNode { id: string; title: string; label?: string; icon: string; color: string; done: boolean }
export interface TimerOption { key: string; name: string; value?: string; on: boolean; run: () => void }

/** Ressorts communs : la glisse (piste, file) et le verre (boutons, menu), un peu plus vif */
export const GLIDE: Transition = { type: 'spring', stiffness: 210, damping: 27, mass: 0.9 };
export const GLASS: Transition = { type: 'spring', stiffness: 420, damping: 30, mass: 0.8 };
export const SOFT = { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const };

const R = 124, LEN = 2 * Math.PI * R; // l'anneau est dessiné dans une boîte de 264
const BUBBLE = 40, STEP = 64, PEEK_MS = 5000;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function FocusStage(p: {
  /** Bulles de la piste, faites puis à faire ; `center` : celle du moment (la dernière quand tout est fait) */
  nodes: StageNode[]; center: number; ended: boolean;
  title?: string; label?: string;
  timeMs: number; over?: boolean; progress: number; running: boolean; resting?: boolean;
  /** Étape dont l'anneau se remplit (juste après « Terminé ») */
  filling: string | null;
  breath?: { word: string; seconds: number; skip: () => void } | null;
  onToggle: () => void; onDone: () => void; onLater?: () => void; onUndo?: (() => void) | null;
  onNow?: (id: string) => void; onUncheck?: (id: string) => void;
  timers: TimerOption[]; chips?: TimerOption[]; onRestart?: () => void;
  /** File : contenu de la feuille, ou bouton qui l'ouvre ailleurs */
  sheet?: (close: () => void) => ReactNode; onQueue?: () => void;
  /** Absent : volet toujours affiché (iPad en paysage) */
  onClose?: () => void;
}) {
  const { nodes, center, ended, sheet: sheetContent, onClose } = p;
  const reduced = !!useReducedMotion();
  const { vibrateLight } = useHaptics();
  const go = (mv: MotionValue<number>, to: number, t: Transition = GLIDE) => animate(mv, to, reduced ? { duration: 0 } : t);

  // ─── Mesures : l'anneau s'adapte à l'écran, la file s'arrête sous l'en-tête réduit ───
  const root = useRef<HTMLDivElement>(null), slot = useRef<HTMLDivElement>(null), mini = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState({ w: 390, h: 844, cy: 370, my: 86, left: 0, ring: 264 });
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => {
      const w = el.clientWidth, h = el.clientHeight;
      const s = slot.current!, m = mini.current!;
      setGeo({ w, h, cy: s.offsetTop + s.offsetHeight / 2, my: m.offsetTop + m.offsetHeight / 2, left: m.offsetLeft, ring: Math.round(clamp(Math.min(w - 126, h * 0.37), 170, w >= 600 ? 320 : 264)) });
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el); ro.observe(slot.current!);
    return () => ro.disconnect();
  }, []);
  const x1 = clamp(geo.w / 2 - 26, geo.ring / 2 + 24, geo.ring / 2 + 48);
  const sheetTop = geo.my + 42, sheetH = Math.max(200, geo.h - sheetTop);

  // ─── Piste ───
  const pos = useMotionValue(center);
  const [peek, setPeek] = useState<string | null>(null);
  const peekAt = peek ? nodes.findIndex(n => n.id === peek) : -1;
  const at = peekAt >= 0 ? peekAt : center;
  const looking = at !== center;
  const cur: StageNode | undefined = nodes[center], shown = nodes[at];
  const panning = useRef<'x' | 'y' | null>(null);
  const from = useRef(0);
  const justPanned = useRef(0);
  const back = useRef(0);
  useEffect(() => { if (!panning.current) go(pos, at); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  // On regarde ailleurs : retour seul à l'étape en cours au bout de 5 s
  useEffect(() => {
    window.clearTimeout(back.current);
    if (looking) back.current = window.setTimeout(() => { if (!panning.current) setPeek(null); }, PEEK_MS);
    return () => window.clearTimeout(back.current);
  }, [peek, looking]);
  // Sens du titre : la suivante arrive de droite, la précédente de gauche
  const shownKey = ended && !looking ? 'fin' : shown?.id ?? 'vide';
  const [slide, setSlide] = useState({ key: shownKey, at, dir: 1 });
  if (slide.key !== shownKey) setSlide({ key: shownKey, at, dir: at < slide.at ? -1 : 1 });

  // ─── File et fermeture ───
  const sheet = useMotionValue(0), drop = useMotionValue(0);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const showSheet = (on: boolean, velocity = 0) => {
    setOpen(on); setMenu(false);
    if (!on) (document.activeElement as HTMLElement | null)?.blur?.();
    go(sheet, on ? 1 : 0, { ...GLIDE, velocity } as Transition);
  };
  const close = () => { vibrateLight(); onClose?.(); };

  const onPanStart = (_: PointerEvent, i: PanInfo) => {
    if (menu) return;
    panning.current = Math.abs(i.offset.x) > Math.abs(i.offset.y) ? 'x' : 'y';
    from.current = pos.get();
  };
  const onPan = (_: PointerEvent, i: PanInfo) => {
    if (panning.current === 'x') {
      if (p.filling || nodes.length < 2) return;
      const raw = from.current - i.offset.x / x1, last = nodes.length - 1;
      const v = raw < 0 ? raw * 0.3 : raw > last ? last + (raw - last) * 0.3 : raw;
      pos.set(v);
      const id = nodes[clamp(Math.round(v), 0, last)].id;
      if (id !== (peek ?? cur?.id)) { vibrateLight(); setPeek(id); }
    } else if (panning.current === 'y') {
      if (i.offset.y < 0) { drop.set(0); if (sheetContent) sheet.set(clamp(-i.offset.y / (sheetH * 0.8), 0, 1)); }
      else { sheet.set(0); if (onClose) drop.set(i.offset.y); }
    }
  };
  const onPanEnd = (_: PointerEvent, i: PanInfo) => {
    const axis = panning.current;
    panning.current = null;
    justPanned.current = Date.now();
    if (axis === 'x' && !p.filling && nodes.length > 1) {
      const to = clamp(Math.round(pos.get() - (i.velocity.x / x1) * 0.12), 0, nodes.length - 1);
      setPeek(to === center ? null : nodes[to].id);
      go(pos, to, { ...GLIDE, velocity: -i.velocity.x / x1 } as Transition);
    } else if (axis === 'y') {
      if (sheet.get() > 0) showSheet(sheet.get() > 0.35 || i.velocity.y < -450, -i.velocity.y / sheetH);
      else if (onClose && (drop.get() > 150 || i.velocity.y > 700)) close();
      else go(drop, 0);
    }
  };
  /** Un glisser qui finit sur un bouton n'est pas un appui */
  const tap = (f: () => void) => () => { if (Date.now() - justPanned.current > 250) f(); };

  // ─── Ce qui dépend de la file ouverte ───
  const away = useTransform(sheet, [0, 0.45], [1, 0]);
  const titleY = useTransform(sheet, [0, 1], [0, -40]);
  const ctrlY = useTransform(sheet, [0, 1], [0, 70]);
  const ringX = useTransform(sheet, v => v * (geo.left + 28 - geo.w / 2));
  const ringY = useTransform(sheet, v => v * (geo.my - geo.cy));
  const ringS = useTransform(sheet, v => 1 - v * (1 - 54 / geo.ring));
  const miniO = useTransform(sheet, [0.6, 1], [0, 1]);
  const miniX = useTransform(sheet, [0.5, 1], [24, 0]);
  const sheetY = useTransform(sheet, v => (1 - v) * (sheetH + 30));
  const sheetV = useTransform(sheet, v => (v > 0.004 ? 'visible' : 'hidden'));
  const radius = useTransform(drop, [0, 60], [0, 44]);
  const dropS = useTransform(drop, [0, 400], [1, 0.93]);

  // Filament : coloré jusqu'à l'étape en cours, gris ensuite
  const xOf = (d: number) => { const a = Math.abs(d); return Math.sign(d) * (a <= 1 ? a * x1 : x1 + (a - 1) * STEP); };
  const doneN = ended ? nodes.length - 1 : center;
  const l0 = useTransform(() => xOf(-pos.get())), lm = useTransform(() => xOf(doneN - pos.get())), l1 = useTransform(() => xOf(nodes.length - 1 - pos.get()));
  const doneW = useTransform(() => Math.max(0, lm.get() - l0.get())), restW = useTransform(() => Math.max(0, l1.get() - lm.get()));

  const color = p.resting ? '#30D158' : (looking ? shown : cur)?.color ?? '#3B82F6';
  const busy = !!p.filling;
  const idle = !looking && !menu && !p.breath;
  const title = looking ? shown?.title : p.title ?? cur?.title;
  const label = looking ? shown?.label : p.label ?? cur?.label;
  const time = `${p.over ? '+' : ''}${clock(p.timeMs)}`;
  const first = Math.max(0, Math.min(at, center) - 11), lastI = Math.max(at, center) + 12;

  const menuH = 16 + p.timers.length * 50 + (p.chips?.length ? 52 : 0) + (p.onRestart ? 50 : 0);
  const barItems = [
    { label: 'Minuteur', Icon: Timer, run: () => { vibrateLight(); setMenu(true); }, hide: ended || !p.timers.length },
    { label: 'Ouvrir la file', Icon: ListVideo, run: () => { vibrateLight(); if (sheetContent) showSheet(true); else p.onQueue?.(); }, hide: !sheetContent && !p.onQueue },
    { label: 'Fermer le Focus', Icon: X, run: close, hide: !onClose },
  ].filter(x => !x.hide);
  const barW = barItems.length * 52 + 12;

  return (
    <motion.div ref={root} className="relative h-full w-full overflow-hidden" data-own-swipe
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)', y: drop, scale: dropS, borderRadius: radius }}>
      <motion.div className="absolute inset-0 flex flex-col pt-safe" style={{ touchAction: 'none' }} onPanStart={onPanStart} onPan={onPan} onPanEnd={onPanEnd} aria-hidden={open || undefined}>
        {/* Étape en cours */}
        <motion.div className="relative flex min-h-[112px] flex-[1.15] items-end justify-center px-7 pb-8 text-center" style={{ opacity: away, y: titleY }}>
          <AnimatePresence initial={false} mode="popLayout" custom={slide.dir}>
            <motion.div key={shownKey} custom={slide.dir} className="flex w-full flex-col items-center gap-2.5"
              variants={{
                enter: (d: number) => ({ opacity: 0, x: 90 * d, filter: 'blur(10px)', scale: 0.96 }),
                here: { opacity: 1, x: 0, filter: 'blur(0px)', scale: 1 },
                exit: (d: number) => ({ opacity: 0, x: -90 * d, filter: 'blur(10px)', scale: 0.96 }),
              }}
              initial="enter" animate="here" exit="exit" transition={{ ...GLIDE, opacity: SOFT, filter: SOFT }}>
              {label && (
                <span className="flex max-w-full items-center gap-[7px] text-[15px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {!ended && shown && <span className="flex flex-shrink-0" style={{ color: ink(shown.color) }}><DynamicIcon name={shown.icon} size={16} /></span>}
                  <span className="truncate">{label}</span>
                </span>
              )}
              <h1 className="line-clamp-3 max-w-[32rem] text-balance text-[34px] font-bold leading-[1.12] tracking-[-0.6px]">{title}</h1>
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* Piste */}
        <div ref={slot} className="relative flex-shrink-0" style={{ height: geo.ring }}>
          <motion.div className="absolute left-1/2 top-1/2 h-0 w-0" style={{ x: ringX, y: ringY, scale: ringS }}>
            <motion.div style={{ opacity: away }} aria-hidden>
              <motion.span className="absolute h-1 rounded-full" style={{ top: -2, left: 0, x: l0, width: doneW, backgroundColor: nodes[Math.max(0, doneN - 1)]?.color, transition: 'background-color .5s' }} />
              <motion.span className="absolute h-1 rounded-full" style={{ top: -2, left: 0, x: lm, width: restW, backgroundColor: 'var(--bg-secondary)' }} />
            </motion.div>
            {nodes.slice(first, lastI).map((n, k) => {
              const i = first + k, now = i === center;
              return (
                <Bubble key={n.id} node={n} index={i} pos={pos} sheet={sheet} ring={geo.ring} x1={x1} current={now} reduced={reduced}
                  color={now && p.resting ? '#30D158' : n.color} progress={now && !n.done ? (p.filling === n.id ? 1 : p.breath ? 0 : p.progress) : 0}
                  dim={!p.running} filled={p.filling === n.id} breathing={now ? p.breath ?? null : null} time={now ? time : ''} over={!!p.over} paused={!p.running}
                  label={now ? (n.done || p.breath ? '' : 'Choisir le minuteur') : n.title}
                  onTap={tap(() => { if (p.breath) p.breath.skip(); else if (i !== at) { vibrateLight(); setPeek(now ? null : n.id); } else if (now && !n.done && !busy) { vibrateLight(); setMenu(true); } })} />
              );
            })}
          </motion.div>
        </div>

        {/* Pause, terminé, plus tard */}
        <motion.div className="relative flex min-h-[120px] flex-[1.2] items-center justify-center pb-3" style={{ opacity: away, y: ctrlY }}>
          <AnimatePresence initial={false} mode="popLayout">
            {looking && shown ? (
              <Pop key="voir">
                <Big color={shown.color} label={shown.done ? 'Remettre dans la file' : 'Faire maintenant'} disabled={shown.done ? !p.onUncheck : !p.onNow}
                  onClick={tap(() => { setPeek(null); if (shown.done) p.onUncheck?.(shown.id); else p.onNow?.(shown.id); })}>
                  {shown.done ? <Undo2 size={36} strokeWidth={2.4} /> : <Play size={36} fill="currentColor" className="ml-1" />}
                </Big>
              </Pop>
            ) : idle && !ended && cur ? (
              <Pop key="agir">
                <Glass size={68} label={p.running ? 'Pause' : 'Reprendre'} onClick={tap(p.onToggle)}><PlayPause running={p.running} size={28} /></Glass>
                <Big color={color} label="Terminé" onClick={tap(p.onDone)}><Check size={42} strokeWidth={2.9} /></Big>
                {p.onLater ? (
                  <Glass size={68} label="Plus tard (à la fin de la file)" onClick={tap(() => { if (!busy) p.onLater!(); })}>
                    <svg aria-hidden width="27" height="27" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 5l10 7-10 7z" /><path d="M19 5v14" /></svg>
                  </Glass>
                ) : null}
              </Pop>
            ) : null}
          </AnimatePresence>
        </motion.div>
        <div className="flex-shrink-0" style={{ height: 'calc(var(--bar-bottom) + 60px)' }} />
      </motion.div>

      {/* En-tête réduit, au-dessus de la file */}
      <div className="pointer-events-none absolute inset-0 pt-safe">
        <div ref={mini} className="mx-auto mt-1 flex h-14 w-[calc(100%-40px)] max-w-[calc(var(--sheet-w)-40px)] items-center gap-2 pl-[72px]">
          <motion.div className="flex min-w-0 flex-1 items-center gap-2" style={{ opacity: miniO, x: miniX, visibility: sheetV, pointerEvents: open ? 'auto' : 'none' }}>
            <span className="min-w-0 flex-1">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span key={cur?.id ?? 'fin'} className="block truncate text-[17px] font-bold" initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -14, filter: 'blur(6px)' }} transition={GLIDE}>{p.title ?? cur?.title}</motion.span>
              </AnimatePresence>
              {!ended && <span className="block text-[15px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>{time}</span>}
            </span>
            {!ended && cur && (
              <>
                <Glass size={48} label={p.running ? 'Pause' : 'Reprendre'} onClick={p.onToggle}><PlayPause running={p.running} size={21} /></Glass>
                <Big size={48} color={cur.color} label="Terminé" onClick={p.onDone}><Check size={24} strokeWidth={3} /></Big>
              </>
            )}
          </motion.div>
        </div>
      </div>

      {/* La file : une feuille qui suit le doigt */}
      {sheetContent && (
        <motion.section aria-label="La file" aria-hidden={!open || undefined} inert={!open}
          className="absolute inset-x-0 mx-auto flex max-w-[var(--sheet-w)] flex-col rounded-t-[34px]"
          style={{ top: sheetTop, height: sheetH + 30, marginBottom: -30, y: sheetY, visibility: sheetV, backgroundColor: 'var(--bg-card)', paddingBottom: 'calc(30px + var(--kb, 0px))' }}>
          <motion.button type="button" aria-label="Refermer la file" className="flex h-11 w-full flex-shrink-0 cursor-grab justify-center pt-2.5" style={{ touchAction: 'none' }}
            onClick={tap(() => showSheet(false))}
            onPan={(_, i) => sheet.set(clamp(1 - i.offset.y / sheetH, 0, 1))}
            onPanEnd={(_, i) => { justPanned.current = Date.now(); showSheet(!(i.offset.y > 110 || i.velocity.y > 450), -i.velocity.y / sheetH); }}>
            <span className="h-[5px] w-[38px] rounded-full opacity-40" style={{ backgroundColor: 'var(--text-secondary)' }} />
          </motion.button>
          <div className="min-h-0 flex-1">{sheetContent(() => showSheet(false))}</div>
        </motion.section>
      )}

      {/* Barre du bas : le verre s'étire pour devenir le choix du minuteur */}
      {menu && <button type="button" aria-label="Fermer le choix" className="absolute inset-0 z-10 cursor-default" onClick={() => setMenu(false)} />}
      <motion.div className="pointer-events-none absolute inset-x-0 z-20 flex h-[52px] items-end justify-center" style={{ bottom: 'var(--bar-bottom)', opacity: away, y: ctrlY, visibility: useTransform(sheet, v => (v > 0.5 ? 'hidden' : 'visible')) }}>
        <AnimatePresence>
          {p.onUndo && !menu && (
            // Une goutte qui se détache de la barre
            <motion.span key="annuler" className="pointer-events-auto absolute bottom-0 h-[52px] w-[52px]" style={{ left: `calc(50% - ${barW / 2 + 64}px)` }}
              initial={{ x: 64, scale: 0.5, opacity: 0 }} animate={{ x: 0, scale: 1, opacity: 1 }} exit={{ x: 64, scale: 0.5, opacity: 0 }} transition={GLASS}>
              <Glass size={52} label="Annuler" onClick={() => { setPeek(null); p.onUndo?.(); }}><Undo2 size={23} strokeWidth={1.9} /></Glass>
            </motion.span>
          )}
        </AnimatePresence>
        <motion.div className="glass pointer-events-auto flex-shrink-0 overflow-hidden" style={{ position: 'relative', ...(menu ? { backgroundColor: 'color-mix(in srgb, var(--bg-secondary) 86%, transparent)' } : {}), transition: 'background-color .25s' }}
          initial={false} animate={{ width: menu ? 290 : barW, height: menu ? menuH : 52, borderRadius: menu ? 32 : 26 }} transition={GLASS}>
          <AnimatePresence initial={false}>
            {!menu ? (
              <motion.div key="barre" role="toolbar" aria-label="Focus" className="absolute bottom-0 left-1/2 flex h-[52px] items-center" style={{ x: '-50%' }}
                initial={{ opacity: 0, scale: 1.25, filter: 'blur(8px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 1.25, filter: 'blur(8px)' }} transition={SOFT}>
                {barItems.map(({ label: l, Icon, run }) => (
                  <motion.button key={l} type="button" whileTap={{ scale: 1.18 }} transition={GLASS} onClick={run} aria-label={l} className="flex h-[52px] w-[52px] items-center justify-center" style={{ color: 'var(--text-primary)' }}>
                    <Icon size={23} strokeWidth={1.9} />
                  </motion.button>
                ))}
              </motion.div>
            ) : (
              <motion.div key="choix" className="absolute bottom-0 left-0 w-[290px] p-2" style={{ originY: 1 }}
                initial={{ opacity: 0, scale: 0.8, filter: 'blur(10px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.8, filter: 'blur(10px)' }} transition={{ ...GLASS, opacity: SOFT, filter: SOFT }}>
                {p.timers.map(o => (
                  <button key={o.key} type="button" aria-pressed={o.on} onClick={() => { o.run(); setMenu(false); }}
                    className="flex h-[50px] w-full items-center rounded-3xl px-4 text-[17px] font-medium" style={{ backgroundColor: o.on ? 'var(--glass-on)' : 'transparent', color: 'var(--text-primary)' }}>
                    <span className="flex-1 text-left">{o.name}</span>
                    <span className="tabular-nums opacity-70">{o.value}</span>
                  </button>
                ))}
                {!!p.chips?.length && (
                  <div className="flex h-[52px] items-center gap-1.5 px-1">
                    {p.chips.map(o => (
                      <button key={o.key} type="button" aria-pressed={o.on} onClick={() => { o.run(); setMenu(false); }}
                        className="h-11 flex-1 rounded-full text-[15px] font-semibold tabular-nums" style={{ backgroundColor: o.on ? 'var(--glass-on)' : 'transparent', color: 'var(--text-primary)' }}>{o.name}</button>
                    ))}
                  </div>
                )}
                {p.onRestart && (
                  <button type="button" onClick={() => { p.onRestart!(); setMenu(false); }} className="flex h-[50px] w-full items-center rounded-3xl px-4 text-[17px] font-medium" style={{ color: 'var(--text-primary)' }}>
                    <span className="flex-1 text-left">Repartir de zéro</span><RotateCcw size={19} className="opacity-70" />
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

/** Une étape sur la piste : petite bulle au bord, grand anneau au centre, sans coupure entre les deux */
function Bubble({ node, index, pos, sheet, ring, x1, current, color, progress, dim, filled, breathing, time, over, paused, label, reduced, onTap }: {
  node: StageNode; index: number; pos: MotionValue<number>; sheet: MotionValue<number>; ring: number; x1: number; current: boolean; color: string; progress: number;
  dim: boolean; filled: boolean; breathing: { word: string; seconds: number } | null; time: string; over: boolean; paused: boolean; label: string; reduced: boolean; onTap: () => void;
}) {
  // Chaque bulle rejoint sa place : « plus tard » la fait filer au bout, les autres avancent
  const idx = useMotionValue(index);
  useEffect(() => { const a = animate(idx, index, reduced ? { duration: 0 } : GLIDE); return () => a.stop(); }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = useTransform(() => idx.get() - pos.get());
  const far = useTransform(d, v => Math.min(1, Math.abs(v)));
  const x = useTransform(() => { const v = d.get(), a = Math.abs(v); return Math.sign(v) * (a <= 1 ? a * x1 : x1 + (a - 1) * STEP); });
  // La goutte s'étire un peu dans le sens du mouvement
  const speed = useVelocity(d);
  const pull = useTransform(() => (reduced ? 0 : Math.min(0.13, Math.abs(speed.get()) * 0.022)));
  const size = useTransform(() => 1 - far.get() * (1 - BUBBLE / ring));
  const scaleX = useTransform(() => size.get() * (1 + pull.get())), scaleY = useTransform(() => size.get() * (1 - pull.get() * 0.7));
  const near = useTransform(far, [0, 0.55], [1, 0]);
  const fillO = useTransform(far, v => (node.done ? v : 0));
  const rim = useTransform(far, v => (node.done ? 1 : v));
  const hide = useTransform(() => (current ? 1 : Math.max(0, 1 - sheet.get() * 2.5)));
  const stroke = useTransform(sheet, [0, 1], [13, 24]);
  const innerO = useTransform(() => near.get() * Math.max(0, 1 - sheet.get() * 2.5));
  const checkO = useTransform(() => 1 - fillO.get());
  // Devient l'étape en cours : son icône laisse la place au temps, en fondu
  const other = useMotionValue(current ? 0 : 1);
  useEffect(() => { const a = animate(other, current ? 0 : 1, { duration: reduced ? 0 : 0.28 }); return () => a.stop(); }, [current]); // eslint-disable-line react-hooks/exhaustive-deps
  const iconO = useTransform(() => Math.max(rim.get(), other.get()));
  const timeO = useTransform(() => innerO.get() * (1 - other.get()));
  const arcColor = over ? '#FF9F0A' : color;
  const mark = node.done || filled;
  return (
    <motion.div className="absolute" style={{ width: ring, height: ring, left: -ring / 2, top: -ring / 2, x, scaleX, scaleY, opacity: hide, zIndex: current ? 2 : 1 }}>
      <motion.div className="h-full w-full" animate={breathing && !reduced ? { scale: [1, 1.09, 1] } : { scale: filled ? [1, 1.045, 1] : 1 }}
        transition={breathing ? { duration: breathing.seconds, ease: 'easeInOut' } : { duration: 0.5, ease: 'easeInOut' }}>
        <svg aria-hidden viewBox="0 0 264 264" className="absolute inset-0 h-full w-full overflow-visible">
          <circle cx="132" cy="132" r={R} fill="var(--bg-app)" />
          <motion.circle cx="132" cy="132" r={R + 6} fill={node.color} style={{ opacity: fillO }} />
          <motion.circle cx="132" cy="132" r={R} fill="none" stroke="var(--bg-secondary)" strokeWidth={stroke} />
          <motion.circle cx="132" cy="132" r={R} fill="none" stroke={node.color} strokeWidth={stroke} style={{ opacity: rim }} />
          {!node.done && (
            <motion.circle cx="132" cy="132" r={R} fill="none" stroke={arcColor} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - progress)} transform="rotate(-90 132 132)"
              style={{ opacity: !current || progress < 0.002 ? 0 : dim && !filled ? 0.45 : 1, transition: filled ? 'stroke-dashoffset .46s cubic-bezier(.45,0,.2,1), opacity .2s' : 'stroke-dashoffset .5s linear, opacity .3s, stroke .5s' }} />
          )}
          {/* Coche : dans la couleur sur l'anneau, foncée sur la bulle pleine */}
          <motion.g initial={false} animate={{ opacity: mark ? 1 : 0, scale: mark ? 1 : 0.6 }} transition={filled ? { ...GLASS, delay: reduced ? 0 : 0.16 } : { duration: node.done ? 0 : 0.2 }} fill="none" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">
            <motion.path d="M94 135l26 26 53-56" stroke={node.color} style={{ opacity: checkO }} />
            <motion.path d="M94 135l26 26 53-56" stroke={onColor(node.color)} style={{ opacity: fillO }} />
          </motion.g>
        </svg>
        {/* Icône de la liste : sur la petite bulle, et en grand quand on regarde une étape à venir */}
        {!node.done && (
          <motion.span className="absolute inset-0 flex items-center justify-center" style={{ opacity: iconO, color: ink(node.color) }} aria-hidden>
            <DynamicIcon name={node.icon} size={ring * 0.42} strokeWidth={2} />
          </motion.span>
        )}
        <motion.button type="button" onClick={onTap} aria-label={label || node.title} className="absolute inset-0 flex items-center justify-center rounded-full">
          {current && !node.done && (
            <motion.span style={{ opacity: timeO }}>
              <span className="block font-semibold tabular-nums tracking-[-2px]" style={{
                fontSize: breathing ? ring * 0.13 : time.length > 5 ? ring * 0.19 : ring * 0.242, letterSpacing: breathing ? 0 : undefined,
                color: over ? 'var(--warning-ink)' : paused ? 'var(--text-secondary)' : 'var(--text-primary)', opacity: filled ? 0 : 1, transform: filled ? 'scale(.8)' : 'none', filter: filled ? 'blur(8px)' : 'none',
                transition: 'opacity .2s, color .25s, transform .3s, filter .2s',
              }}>{breathing ? breathing.word : time}</span>
            </motion.span>
          )}
        </motion.button>
      </motion.div>
    </motion.div>
  );
}

function Pop({ children, ref }: { children: ReactNode; ref?: React.Ref<HTMLDivElement> }) {
  return (
    <motion.div ref={ref} className="flex items-center justify-center gap-[30px]" initial={{ opacity: 0, scale: 0.8, filter: 'blur(8px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
      exit={{ opacity: 0, scale: 0.8, filter: 'blur(8px)' }} transition={{ ...GLASS, opacity: SOFT, filter: SOFT }}>{children}</motion.div>
  );
}

/** Bouton de menu en verre : grossit un peu sous le doigt, comme sur iOS 26 */
export function Glass({ size, label, onClick, children }: { size: number; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <motion.button type="button" whileTap={{ scale: 1.12 }} transition={GLASS} onClick={onClick} aria-label={label} className="flex-shrink-0" style={{ width: size, height: size, color: 'var(--text-primary)' }}>
      <span className="glass flex h-full w-full items-center justify-center rounded-full">{children}</span>
    </motion.button>
  );
}

/** Le seul bouton coloré, en verre teinté */
export function Big({ size = 88, color, label, onClick, disabled, children }: { size?: number; color: string; label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <motion.button type="button" whileTap={{ scale: 1.1 }} transition={GLASS} onClick={onClick} disabled={disabled} aria-label={label} className="flex-shrink-0 disabled:opacity-40" style={{ width: size, height: size }}>
      <span className="glass flex h-full w-full items-center justify-center rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 90%, transparent)`, color: onColor(color), transition: 'background-color .5s, color .5s' }}>{children}</span>
    </motion.button>
  );
}

function PlayPause({ running, size }: { running: boolean; size: number }) {
  return (
    <span className="relative" style={{ width: size, height: size }}>
      <AnimatePresence initial={false}>
        <motion.svg key={running ? 'pause' : 'play'} aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="absolute inset-0"
          initial={{ opacity: 0, scale: 0.4, filter: 'blur(4px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ opacity: 0, scale: 0.4, filter: 'blur(4px)' }} transition={GLASS}>
          {running ? <><rect x="5.500" y="4" width="4.800" height="16" rx="1.300" /><rect x="13.700" y="4" width="4.800" height="16" rx="1.300" /></>
            : <path d="M7.500 4.700v14.600a.9.9 0 0 0 1.400.75l11-7.300a.9.9 0 0 0 0-1.500l-11-7.300a.9.9 0 0 0-1.400.75z" />}
        </motion.svg>
      </AnimatePresence>
    </span>
  );
}
