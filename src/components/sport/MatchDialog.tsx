// Question posée quand une séance est faite un jour non prévu
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAppStore } from '@/store/useAppStore';
import { workoutDate } from '@/sport/hevy';
import type { MatchQuestion } from '@/sport/plan';
import { BottomSheet } from './BottomSheet';

const day = (d: string) => format(parseISO(d), 'EEEE d MMMM', { locale: fr });

export function MatchDialog({ question, onAnswer }: { question: MatchQuestion | null; onAnswer: (yes: boolean) => void }) {
  const accent = useAppStore(s => s.settings.accentColor);
  return (
    <BottomSheet open={!!question} onClose={() => onAnswer(false)} height="60dvh" z={60}>
      {question && (
        <div className="px-5 pb-8">
          {question.bonus ? (
            <p className="text-[17px] leading-snug" style={{ color: 'var(--text-primary)' }}>
              🔥 Tu vas perdre ta flamme : la séance du <b>{day(question.target)}</b> n'a pas été faite.
              Utiliser <b>« {question.workout.title} »</b> du {day(workoutDate(question.workout))} pour compléter ton puzzle ?
            </p>
          ) : (
          <p className="text-[17px] leading-snug" style={{ color: 'var(--text-primary)' }}>
            La séance <b>« {question.workout.title} »</b> du {day(workoutDate(question.workout))} correspond-elle
            à la séance {question.missed ? 'manquée' : 'prévue'} du <b>{day(question.target)}</b> ?
          </p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onAnswer(false)} className="rounded-2xl py-3.5 text-[15px] font-semibold"
              style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>Non</button>
            <button type="button" onClick={() => onAnswer(true)} className="rounded-2xl py-3.5 text-[15px] font-semibold text-white"
              style={{ backgroundColor: accent }}>Oui</button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
