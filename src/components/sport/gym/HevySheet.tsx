// Hevy : relier ses exercices aux nôtres, tout copier dans PlannerOS, puis garder les deux ou se déconnecter.
import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { callHevy } from '@/sport/hevy';
import { useSportStore } from '@/sport/useSportStore';
import { exoById } from '@/sport/gym/catalog';
import { plural } from '@/sport/gym/calc';
import { autoLink, hevyExos, isLoose, relink, type HevyExo } from '@/sport/gym/hevyLink';
import { copyFromHevy, moveState, type MoveResult, type MoveStep } from '@/sport/gym/hevyMove';
import { selectLinks, selectSessions, useGym } from '@/sport/gym/store';
import { BottomSheet } from '../BottomSheet';
import { ExoPicker } from './ExoPicker';
import { Big, ExoImage, H3, TextButton, Tile } from './ui';
import { P, S, SOFT } from './kit';

export function HevySheet({ open, onClose, leaving = false, z = 60 }: { open: boolean; onClose: () => void; /** ouverte par « Déconnecter » */ leaving?: boolean; z?: number }) {
  const [links, setLinks] = useState(false), [busy, setBusy] = useState(false);
  return (
    <>
      {/* Pendant la copie, la feuille peut se fermer : la copie continue */}
      <BottomSheet open={open} onClose={onClose} z={z} header={<h2 className="px-5 pb-3 text-[24px] font-bold" style={P}>{leaving ? 'Déconnecter Hevy' : 'Passer à PlannerOS'}</h2>}>
        <Move busy={busy} setBusy={setBusy} leaving={leaving} onLinks={() => setLinks(true)} onClose={onClose} />
      </BottomSheet>
      <LinkSheet open={open && links} z={z + 5} onClose={() => setLinks(false)} />
    </>
  );
}

function useHevyExos() {
  const raw = useSportStore(s => s.raw), items = useGym(s => s.items);
  return useMemo(() => hevyExos(raw, selectSessions(items), selectLinks(items)), [raw, items]);
}

function Move({ busy, setBusy, leaving, onLinks, onClose }: { busy: boolean; setBusy: (b: boolean) => void; leaving: boolean; onLinks: () => void; onClose: () => void }) {
  const code = useAppStore(s => s.settings.syncCode);
  const raw = useSportStore(s => s.raw), connected = useSportStore(s => s.connected), items = useGym(s => s.items), syncError = useGym(s => s.syncError);
  const state = useMemo(() => moveState(raw), [raw, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const exos = useHevyExos(), loose = exos.filter(x => !x.link).length;
  const [step, setStep] = useState<MoveStep | null>(null);
  const [done, setDone] = useState<MoveResult | null>(null);
  const [sure, setSure] = useState(false), [error, setError] = useState('');
  useEffect(() => { autoLink(raw); }, [raw]);

  const safe = !state.left && !state.photosLeft && !syncError;
  const copied = state.sessions > 0 && !state.left && !state.photosLeft;
  const copy = async () => {
    if (!code || busy) return;
    setBusy(true); setError(''); setDone(null);
    try { setDone(await copyFromHevy(code, setStep)); } catch (e) { setError(e instanceof Error ? e.message : 'Copie impossible'); }
    setStep(null); setBusy(false);
  };
  const disconnect = async () => {
    if (!code) return;
    setBusy(true); setError('');
    try {
      const r = await callHevy(code, 'disconnect');
      await useSportStore.getState().replaceAll(r.workouts ?? []);
      useSportStore.getState().setConnected(false);
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Action impossible'); }
    setBusy(false);
  };
  const share = step && step.all ? step.done / step.all : 0;

  return (
    <div className="space-y-4 px-5 pb-10">
      <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2">
        <Tile label="Séances" value={String(state.sessions)} /><Tile label="Exercices" value={String(exos.length)} /><Tile label="Photos" value={String(state.photos)} />
      </div>
      {exos.length > 0 && (
        <button type="button" onClick={onLinks} className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-4 text-left" style={SOFT}>
          <span className="flex-1 text-[16px] font-semibold" style={P}>Exercices reliés</span>
          {loose ? <span className="rounded-full px-2.5 py-0.5 text-[14px] font-bold" style={{ backgroundColor: 'var(--accent-color)', color: 'var(--on-accent)' }}>{loose} à voir</span> : <Check size={18} style={{ color: 'var(--accent-ink)' }} aria-label="Tous reliés" />}
          <ChevronRight size={18} style={S} />
        </button>
      )}

      {busy && step ? (
        <div role="status" className="rounded-2xl px-4 py-4" style={SOFT}>
          <p className="flex justify-between text-[16px] font-semibold" style={P}><span>{step.text}…</span>{step.all > 1 && <span className="tabular-nums" style={S}>{step.done}/{step.all}</span>}</p>
          <span className="mt-3 block h-2 overflow-hidden rounded-full" style={{ backgroundColor: 'color-mix(in srgb, var(--text-secondary) 22%, transparent)' }}>
            <span className={`block h-full rounded-full ${step.all > 1 ? '' : 'animate-pulse'}`} style={{ width: step.all > 1 ? `${Math.max(4, share * 100)}%` : '40%', backgroundColor: 'var(--accent-color)', transition: 'width .3s' }} />
          </span>
        </div>
      ) : copied ? (
        <p className="flex items-center gap-2 px-1 text-[16px] font-semibold" style={P}><Check size={20} color="#30D158" strokeWidth={3} /> Tout est dans PlannerOS</p>
      ) : (
        <p className="px-1 text-[15px] leading-snug" style={S}>Séances, routines et photos sont copiées. Rien ne change dans Hevy.</p>
      )}
      {done && done.sessions + done.routines + done.photos > 0 && <p className="px-1 text-[14px]" style={S}>{[done.sessions && plural(done.sessions, 'séance'), done.routines && plural(done.routines, 'routine'), done.photos && plural(done.photos, 'photo')].filter(Boolean).join(' · ')}</p>}
      {(error || !!done?.problems.length) && <p role="alert" className="px-1 text-[14px]" style={{ color: 'var(--danger-ink)' }}>{error || `À reprendre : ${done!.problems.join(', ')}.`}</p>}

      {!busy && connected && (
        <div className="space-y-1 pt-1">
          {!copied || done?.problems.length ? <Big onClick={() => void copy()}>{done ? 'Reprendre la copie' : 'Tout copier'}</Big>
            : <Big soft={leaving} onClick={onClose}>{leaving ? 'Garder Hevy relié' : 'Garder les deux'}</Big>}
          {safe && state.sessions > 0
            ? <TextButton danger onClick={() => void disconnect()}>Déconnecter Hevy</TextButton>
            : (leaving || done) && <TextButton danger onClick={() => (sure ? void disconnect() : setSure(true))}>{sure ? 'Oui, perdre ce qui n’est pas copié' : 'Déconnecter sans tout copier'}</TextButton>}
        </div>
      )}
    </div>
  );
}

/** Chaque exercice de Hevy et le nôtre. Ceux à voir d'abord */
export function LinkSheet({ open, onClose, z }: { open: boolean; onClose: () => void; z: number }) {
  const [pick, setPick] = useState<HevyExo | null>(null);
  return (
    <>
      <BottomSheet open={open} onClose={onClose} z={z} header={<h2 className="px-5 pb-3 text-[24px] font-bold" style={P}>Exercices</h2>}>
        <Links onPick={setPick} />
      </BottomSheet>
      <ExoPicker open={!!pick} single title={pick?.title} already={[]} z={z + 5} onClose={() => setPick(null)}
        onPick={([id]) => { const e = exoById(useGym.getState().items, id); if (pick && e) relink(pick.id, pick.title, e); }} />
    </>
  );
}
function Links({ onPick }: { onPick: (x: HevyExo) => void }) {
  const all = useHevyExos(), items = useGym(s => s.items);
  const loose = all.filter(isLoose), linked = all.filter(x => !isLoose(x));
  const row = (x: HevyExo, todo: boolean) => {
    const exo = x.link ? exoById(items, x.link.ex) : null;
    return (
      <button key={x.id} type="button" onClick={() => onPick(x)} className="flex min-h-[64px] w-full items-center gap-3 text-left">
        <ExoImage exo={todo ? null : exo} name={x.title} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[16px] font-semibold leading-tight" style={P}>{todo ? x.title : exo?.name ?? x.link!.name}</span>
          <span className="mt-0.5 block truncate text-[13px]" style={S}>{todo ? plural(x.count, 'séance') : x.title}</span>
        </span>
        {todo ? <span className="flex-shrink-0 rounded-full px-3.5 py-2 text-[14px] font-bold" style={{ backgroundColor: 'var(--accent-color)', color: 'var(--on-accent)' }}>Relier</span> : <ChevronRight size={18} style={S} className="flex-shrink-0" />}
      </button>
    );
  };
  return (
    <div className="space-y-5 px-5 pb-10">
      {loose.length > 0 && <div><H3>À relier</H3><p className="px-1 pt-0.5 text-[14px]" style={S}>Sinon, ils gardent leur nom.</p><div className="mt-1">{loose.map(x => row(x, true))}</div></div>}
      {linked.length > 0 && <div><H3>Reliés</H3><div className="mt-1">{linked.map(x => row(x, false))}</div></div>}
    </div>
  );
}
