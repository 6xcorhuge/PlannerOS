// Routine reçue par lien : aperçu, puis on ajoute sa copie.
import { useState } from 'react';
import { Link2Off } from 'lucide-react';
import { notify } from '@/lib/notice';
import { needsHomeScreenInstall } from '@/lib/push';
import { useAppStore } from '@/store/useAppStore';
import { CopyForOtherApp } from '@/components/common/CopyForOtherApp';
import { BottomSheet } from '../BottomSheet';
import { addShared, useRoutineShare, type SharedRoutine } from '@/sport/gym/share';
import { exoById } from '@/sport/gym/catalog';
import { useGym } from '@/sport/gym/store';
import { useSportUI } from '@/sport/gym/ui';
import type { CustomExo } from '@/sport/gym/types';
import { itemLine, routineTotal } from './routineText';
import { SupersetTag } from './Superset';
import { supersetPlaces } from '@/sport/gym/superset';
import { Big, ExoImage, TextButton } from './ui';
import { P, S } from './kit';

export function SharedRoutineSheet() {
  const { incoming, close } = useRoutineShare();
  return (
    <BottomSheet open={!!incoming} onClose={close} z={70}>
      {incoming && (incoming.routine ? <Preview r={incoming.routine} link={incoming.link} pasted={incoming.pasted} onClose={close} /> : (
        <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
          <Link2Off size={32} style={S} />
          <h2 className="text-lg font-bold" style={P}>Lien illisible</h2>
          <p className="text-sm" style={S}>Il a peut-être été coupé en route. Demande à la personne de te le renvoyer.</p>
          <div className="w-full"><Big soft onClick={close}>Fermer</Big></div>
        </div>
      ))}
    </BottomSheet>
  );
}

function Preview({ r, link, pasted, onClose }: { r: SharedRoutine; link: string; pasted: boolean; onClose: () => void }) {
  const items = useGym(s => s.items);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const places = supersetPlaces(r.items);
  const inSafari = !pasted && needsHomeScreenInstall();
  // Exercices sur mesure de l'ami : pas encore chez toi, on montre ceux du lien
  const seen = { ...Object.fromEntries(r.custom.map((c: CustomExo) => [`ex:${c.id}`, { updatedAt: 0, data: c }])), ...items };
  const copy = () => navigator.clipboard.writeText(link).then(() => setCopied('yes'), () => setCopied('failed'));
  const add = () => {
    addShared(r);
    onClose();
    useSportUI.getState().go('book', 'routines');
    useAppStore.getState().setActiveTab('sport');
    notify(`« ${r.name} » ajoutée`);
  };
  return (
    <div className="px-5 pb-8">
      <p className="text-[13px] font-semibold" style={S}>Routine partagée avec toi</p>
      <h2 className="mt-1 break-words text-[24px] font-bold leading-tight" style={P}>{r.name}</h2>
      <p className="mb-2 text-[14px]" style={S}>{routineTotal(r.items)}</p>
      {r.items.map((x, i) => {
        const exo = exoById(seen, x.ex);
        return (
          <div key={i} className="flex min-h-[60px] items-center gap-3">
            <ExoImage exo={exo} name="?" />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[15px] font-semibold leading-tight" style={P}>{exo?.name ?? 'Exercice inconnu'}</p>
              <p className="text-[13px]" style={S}>{itemLine(x, places[i])}</p>
            </div>
            {places[i] && <SupersetTag n={places[i].n} />}
          </div>
        );
      })}
      <div className="mt-5">
        {inSafari ? <><Big onClick={() => void copy()}>{copied === 'yes' ? 'Copiée' : 'Copier pour mon app PlannerOS'}</Big><p role="status" className="px-2 pt-2 text-center text-[13px]" style={S}>{copied === 'failed' ? 'Copie impossible : copie le lien depuis le message reçu, puis colle-le' : 'Dans l’app installée, colle'} dans Boîte de réception › « Ajouter une tâche… ».</p><TextButton onClick={add}>Ajouter ici, dans le navigateur</TextButton></>
          : <><Big onClick={add}>Ajouter à mes routines</Big>{!pasted && <CopyForOtherApp done={copied === 'yes'} failed={copied === 'failed'} onCopy={() => void copy()} />}</>}
      </div>
    </div>
  );
}
