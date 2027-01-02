// Relier Apple Santé : l'adresse à copier, le raccourci à créer, et la confirmation dès que les premières mesures arrivent.
import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { fr } from 'date-fns/locale';
import { notify } from '@/lib/notice';
import { usePrefs } from '@/lib/prefs';
import { useAppStore } from '@/store/useAppStore';
import { SANTE_PREF, santeUrl, setSante, stopSante, takeSante, type SantePref } from '@/sport/gym/sante';
import { plural } from '@/sport/gym/calc';
import { BottomSheet } from '../BottomSheet';
import { Big, H3, TextButton } from './ui';
import { P, S, SOFT } from './kit';

export const useSante = () => usePrefs(s => s.items[SANTE_PREF]?.data as SantePref | undefined);
export const santeAgo = (at: number) => (Date.now() - at < 60_000 ? 'à l’instant' : `il y a ${formatDistanceToNowStrict(at, { locale: fr })}`);

export function SanteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <BottomSheet open={open} onClose={onClose} header={<h2 className="px-5 pb-3 text-[24px] font-bold" style={P}>Apple Santé</h2>}><Body onClose={onClose} /></BottomSheet>;
}

const NAME = '06_Mesures santé';
/** Champs du formulaire, et le nom de chaque donnée dans Santé */
const FIELDS = [['poids', 'Poids'], ['graisse', 'Taux de masse grasse'], ['maigre', 'Masse corporelle maigre'], ['imc', 'Indice de masse corporelle']] as const;

function Body({ onClose }: { onClose: () => void }) {
  const code = useAppStore(s => s.settings.syncCode);
  const sante = useSante();
  const [url, setUrl] = useState(''), [error, setError] = useState('');
  const got = !!sante?.at;
  useEffect(() => { if (code) void santeUrl(code).then(setUrl); }, [code]);
  // Ouverte : on guette l'arrivée des mesures
  useEffect(() => {
    if (!code) return;
    if (!sante?.on) setSante({ ...sante, on: true });
    const look = () => void takeSante(code).then(() => setError('')).catch(e => setError(e instanceof Error ? e.message : 'Le serveur ne répond pas'));
    look();
    const id = window.setInterval(look, 4_000);
    return () => window.clearInterval(id);
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!code) return <p className="px-5 pb-10 text-[16px] leading-snug" style={S}>Active d’abord la synchro dans Paramètres › Sauvegarde et synchro.</p>;

  const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => notify('Copié', { Icon: Check })); };
  const Copyable = ({ text, show }: { text: string; show?: string }) => (
    <button type="button" onClick={() => copy(text)} aria-label={`Copier ${show ?? text}`} className="mt-2 flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 text-left" style={SOFT}>
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold" style={P}>{show ?? text}</span><Copy size={17} style={{ color: 'var(--accent-ink)' }} />
    </button>
  );
  return (
    <div className="space-y-5 px-5 pb-10">
      <div className="flex items-center gap-3 rounded-2xl px-4 py-3.5" style={SOFT} role="status">
        {got ? <Check size={22} color="#30D158" strokeWidth={3} /> : <span className="h-2.5 w-2.5 flex-shrink-0 animate-pulse rounded-full" style={{ backgroundColor: 'var(--accent-color)' }} />}
        <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold" style={P}>{got ? 'Relié' : 'En attente de tes mesures'}</span>
          <span className="block text-[14px]" style={error ? { color: 'var(--danger-ink)' } : S}>{error || (got ? `${plural(sante!.n ?? 0, 'mesure')} · ${santeAgo(sante!.at!)}` : 'Crée le raccourci ci-dessous, une seule fois.')}</span></span>
      </div>

      <Step n={1} title="Copie ton adresse privée"><p>Ne la partage pas : elle permet d’ajouter des mesures ici.</p>{url && <Copyable text={url} show="Mon adresse" />}</Step>
      <Step n={2} title="Cherche tes mesures">
        <p>Dans l’app Raccourcis, touche +. Ajoute <b style={P}>Rechercher des échantillons de l’app Santé</b> quatre fois, une par mesure :</p>
        <ul className="mt-2 space-y-1">{FIELDS.map(([id, label]) => <li key={id} className="flex gap-2"><span aria-hidden>•</span><span style={P}>{label}</span></li>)}</ul>
        <p className="mt-2">Dans chacune, ajoute le filtre <b style={P}>Date de début</b> › dans les derniers › <b style={P}>30 jours</b>.</p>
      </Step>
      <Step n={3} title="Envoie-les">
        <p>Ajoute <b style={P}>Obtenir le contenu de l’URL</b> et colle ton adresse. Déplie-la : méthode <b style={P}>POST</b>, corps <b style={P}>Formulaire</b>.</p>
        <p className="mt-2">Ajoute quatre champs Texte. Dans chacun, mets les échantillons de la bonne recherche deux fois, séparés par <b style={P}>|</b> :</p>
        <div className="mt-2 overflow-hidden rounded-2xl" style={SOFT}>
          {FIELDS.map(([id], i) => <p key={id} className="flex items-baseline gap-3 px-4 py-2.5 text-[14px]" style={{ borderTop: i ? '1px solid var(--border-subtle)' : undefined }}><b className="w-[64px] flex-shrink-0" style={P}>{id}</b><span>Valeur <b style={P}>|</b> Date de début</span></p>)}
        </div>
        <p className="mt-2">Touche un échantillon déjà placé pour choisir Valeur ou Date de début.</p>
      </Step>
      <Step n={4} title="Lance-le une fois"><p>Accepte l’accès à Santé. Les mesures arrivent ici toutes seules.</p><Copyable text={NAME} /></Step>
      <Step n={5} title="Rends-le automatique">
        <p>Raccourcis › Automatisation › + › <b style={P}>App</b>. Choisis l’app de ta balance, <b style={P}>Est fermée</b>, <b style={P}>Exécuter immédiatement</b>, puis ce raccourci.</p>
        <p className="mt-2">L’iPhone doit être déverrouillé : verrouillé, Santé ne donne rien.</p>
      </Step>
      <div><H3>Tout ton historique</H3><p className="px-1 pt-1 text-[15px] leading-snug" style={S}>Mets « 5 années » à la place de « 30 jours », lance-le une fois, puis remets 30 jours.</p></div>

      {got && <Big onClick={onClose}>Terminé</Big>}
      {sante?.on && <TextButton danger onClick={() => void stopSante(code).then(() => { setSante({ on: false }); onClose(); notify('Apple Santé n’envoie plus rien'); }).catch(() => setError('Le serveur ne répond pas'))}>Arrêter</TextButton>}
    </div>
  );
}
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex gap-3.5">
      <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[15px] font-bold" style={{ backgroundColor: 'var(--accent-color)', color: 'var(--on-accent)' }}>{n}</span>
      <div className="min-w-0 flex-1 text-[15px] leading-snug" style={S}><h3 className="mb-1 pt-0.5 text-[17px] font-bold" style={P}>{title}</h3>{children}</div>
    </section>
  );
}
