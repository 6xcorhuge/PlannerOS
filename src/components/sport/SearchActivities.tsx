// « Chercher mes activités » depuis une séance prévue : synchronise Hevy et Garmin,
// puis demande si les activités trouvées correspondent à la séance.
import { useState } from 'react';
import { ExternalLink, Loader2, RefreshCw, Search } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { activityCandidates, isPending, type Session } from '@/sport/plan';
import { validateActivities } from '@/sport/actions';
import type { HevyWorkout } from '@/sport/hevy';
import { sportMeta } from '@/sport/icons';
import { useHaptics } from '@/hooks/useHaptics';
import { ActivityLine, ActivityPicker } from './ActivityPicker';
import { openGarminConnect } from './sportActions';

type Step = 'idle' | 'searching' | 'found' | 'choose' | 'nomatch' | 'nothing';

export function SearchActivities({ session, onDone }: { session: Session; onDone: () => void }) {
  const accent = useAppStore(s => s.settings.accentColor);
  const code = useAppStore(s => s.settings.syncCode);
  const { vibrateLight, vibrateMedium } = useHaptics();
  const [step, setStep] = useState<Step>('idle');
  const [found, setFound] = useState<HevyWorkout[]>([]);
  const [error, setError] = useState<string | null>(null);
  const title = session.task?.title ?? sportMeta(session.type).title;
  const planned = session.plannedDate!;

  const search = async () => {
    vibrateLight();
    setStep('searching');
    setError(null);
    try {
      if (code) await useSportStore.getState().pull(code);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Synchronisation impossible');
    }
    const { plan, workouts } = useSportStore.getState();
    const dates = [planned, ...(session.task?.date ? [session.task.date] : [])];
    const list = activityCandidates(plan, workouts, dates);
    setFound(list);
    setStep(list.length ? 'found' : 'nothing');
  };

  const attach = (ids: string[], groupTitle = title) => {
    vibrateMedium();
    validateActivities(ids, { groupTitle, target: planned });
    onDone();
  };
  const keepOutside = () => {
    vibrateLight();
    const { plan, updatePlan } = useSportStore.getState();
    // Enregistrées, mais elles ne remplissent pas la séance prévue
    updatePlan({ matches: { ...plan.matches, ...Object.fromEntries(found.map(w => [w.id, null])) } }, code);
    validateActivities(found.map(w => w.id));
    onDone();
  };

  const btn2 = 'flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold';
  const plan = useSportStore.getState().plan;

  if (step === 'idle') return (
    <button type="button" onClick={search} className={`mt-2 ${btn2}`}
      style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
      <Search size={18} /> Chercher mes activités
    </button>
  );

  return (
    <div className="mt-4 rounded-2xl p-4" style={{ backgroundColor: 'var(--bg-card)', boxShadow: `inset 0 0 0 1px ${accent}55` }}>
      {step === 'searching' && (
        <div className="flex flex-col items-center gap-3 py-6">
          <Loader2 size={28} className="animate-spin" color={accent} />
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Recherche dans Hevy et Garmin Connect…</p>
        </div>
      )}

      {step === 'found' && (
        <div className="space-y-2">
          <p className="text-[15px] font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
            {found.length > 1 ? 'Ces activités correspondent-elles' : 'Cette activité correspond-elle'} à « {title} » du {format(parseISO(planned), 'EEEE d MMMM', { locale: fr })} ?
          </p>
          {found.map(w => <ActivityLine key={w.id} w={w} pending={isPending(plan, w.id)} />)}
          {found.length > 1 && (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Elles seront regroupées sous « {title} ».</p>
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onClick={() => { vibrateLight(); setStep('choose'); }} className="rounded-2xl py-3.5 text-[15px] font-semibold"
              style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Non</button>
            <button type="button" onClick={() => attach(found.map(w => w.id))} className="rounded-2xl py-3.5 text-[15px] font-semibold text-white"
              style={{ backgroundColor: accent }}>Oui</button>
          </div>
        </div>
      )}

      {step === 'choose' && (
        <div className="space-y-2">
          <p className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>Lesquelles font partie de « {title} » ?</p>
          <ActivityPicker items={found} defaultTitle={title}
            confirmLabel={n => (n > 1 ? `Valider ces ${n} activités` : 'Valider cette activité')}
            onConfirm={(ids, t) => attach(ids, t || title)} />
          <button type="button" onClick={() => { vibrateLight(); setStep('nomatch'); }} className={btn2}
            style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
            Aucune ne correspond
          </button>
        </div>
      )}

      {step === 'nomatch' && (
        <div className="space-y-2">
          <p className="text-[15px] font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
            Que faire de {found.length > 1 ? 'ces activités' : 'cette activité'} ?
          </p>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            « {title} » reste à faire. {found.length > 1 ? 'Elles' : 'Elle'} peu{found.length > 1 ? 'vent' : 't'} être enregistrée{found.length > 1 ? 's' : ''} à part.
          </p>
          <button type="button" onClick={keepOutside} className={`${btn2} text-white`} style={{ backgroundColor: accent }}>
            Les enregistrer quand même (hors séance)
          </button>
          <button type="button" onClick={() => { vibrateLight(); setStep('idle'); }} className={btn2}
            style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
            Les laisser en attente
          </button>
        </div>
      )}

      {step === 'nothing' && (
        <div className="space-y-2">
          <p className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>Rien de nouveau pour l'instant</p>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {error ?? "Ta montre ne s'est peut-être pas encore synchronisée : ouvre Garmin Connect, attends la fin de la synchro, puis réessaie."}
          </p>
          <button type="button" onClick={openGarminConnect} className={btn2}
            style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
            <ExternalLink size={18} /> Ouvrir Garmin Connect
          </button>
          <button type="button" onClick={search} className={`${btn2} text-white`} style={{ backgroundColor: accent }}>
            <RefreshCw size={18} /> Réessayer
          </button>
        </div>
      )}
    </div>
  );
}
