// Connexion à Hevy (Hevy Pro) : la clé API est envoyée une fois au serveur
// PlannerOS, qui la garde et récupère les séances pour tous tes appareils.
import { Suspense, useEffect, useState } from 'react';
import { ArrowRightLeft, Dumbbell, RefreshCw } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '@/store/useAppStore';
import { useSportStore } from '@/sport/useSportStore';
import { callHevy } from '@/sport/hevy';
import { isHevy } from '@/sport/hevyRead';
import { lazyWithReload } from '@/lib/lazyWithReload';

// Avec le catalogue d'exercices : chargée seulement quand on l'ouvre
const HevySheet = lazyWithReload(() => import('@/components/sport/gym/HevySheet'), m => m.HevySheet);

export function HevyCard({ onStatus }: { onStatus: (msg: string) => void }) {
  const settings = useAppStore(state => state.settings);
  const code = settings.syncCode;
  const { connected, setConnected, replaceAll, pull, syncing, raw } = useSportStore(
    useShallow(s => ({ connected: s.connected, setConnected: s.setConnected, replaceAll: s.replaceAll, pull: s.pull, syncing: s.syncing, raw: s.raw }))
  );
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  /** Feuille Hevy : copier, ou se déconnecter. Reste montée une fois ouverte (la copie continue si on la ferme) */
  const [sheet, setSheet] = useState<{ open: boolean; leaving: boolean } | null>(null);
  const count = raw.filter(isHevy).length;
  const [userName, setUserName] = useState<string | null>(null);

  // L'autre appareil a peut-être déjà relié Hevy : on vérifie côté serveur
  useEffect(() => {
    if (!code) return;
    callHevy(code, 'status')
      .then(r => { setConnected(!!r.connected); useSportStore.getState().setGarminConnected(!!r.garmin); setUserName(r.userName ?? null); })
      .catch(() => undefined);
  }, [code, setConnected]);

  const handleConnect = async () => {
    if (!code || !keyInput.trim()) return;
    setBusy(true);
    try {
      const r = await callHevy(code, 'connect', keyInput.trim());
      await replaceAll(r.workouts ?? [], r.templates);
      setConnected(true);
      setUserName(r.userName ?? null);
      setKeyInput('');
      onStatus(`Hevy relié : ${r.count ?? 0} séance${(r.count ?? 0) > 1 ? 's' : ''} importée${(r.count ?? 0) > 1 ? 's' : ''}.`);
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Connexion impossible');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl p-4 space-y-3" style={{ backgroundColor: 'var(--bg-card)' }}>
      <div>
        <h4 className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          <Dumbbell size={16} style={{ color: 'var(--accent-ink)' }} /> Séances Hevy
        </h4>
        <p className="text-xs leading-relaxed mt-1" style={{ color: 'var(--text-secondary)' }}>
          Tes séances enregistrées dans Hevy arrivent toutes seules dans PlannerOS : onglet Sport,
          et la tâche sport du jour se coche quand tu termines ta séance.
        </p>
      </div>

      {!code ? (
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Active d'abord la synchro (Paramètres › Sauvegarde et synchro) : elle sert à relier Hevy à tous tes appareils.
        </p>
      ) : connected ? (
        <>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {userName ? `Compte ${userName} · ` : ''}{count} séance{count > 1 ? 's' : ''}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy || syncing}
              onClick={() => void pull(code).then(n => onStatus(n ? `${n} nouveauté${n > 1 ? 's' : ''} Hevy.` : 'Hevy est à jour.'))}
              className="flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-[color:var(--on-accent)] disabled:opacity-60"
              style={{ backgroundColor: settings.accentColor }}
            >
              <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} /> Actualiser
            </button>
            <button
              type="button"
              onClick={() => setSheet({ open: true, leaving: false })}
              className="flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold"
              style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
            >
              <ArrowRightLeft size={16} /> Copier ici
            </button>
          </div>
          <button type="button" onClick={() => setSheet({ open: true, leaving: true })} className="min-h-[44px] w-full text-sm font-semibold" style={{ color: 'var(--danger-ink)' }}>Déconnecter</button>
        </>
      ) : (
        <>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Sur hevy.com (ordinateur) : Settings › Developer › crée une clé API (Hevy Pro), puis colle-la ici.
          </p>
          <input
            type="password"
            autoComplete="off"
            value={keyInput}
            onChange={e => setKeyInput(e.target.value)}
            placeholder="Clé API Hevy"
            className="w-full rounded-xl px-3 py-3 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
          />
          <button
            type="button"
            disabled={busy || !keyInput.trim()}
            onClick={() => void handleConnect()}
            className="w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-[color:var(--on-accent)] disabled:opacity-60"
            style={{ backgroundColor: settings.accentColor }}
          >
            {busy ? <RefreshCw size={16} className="animate-spin" /> : <Dumbbell size={16} />}
            {busy ? 'Import de tes séances…' : 'Relier Hevy'}
          </button>
        </>
      )}
      {sheet && <Suspense fallback={null}><HevySheet open={sheet.open} leaving={sheet.leaving} onClose={() => setSheet(x => x && { ...x, open: false })} /></Suspense>}
    </div>
  );
}
