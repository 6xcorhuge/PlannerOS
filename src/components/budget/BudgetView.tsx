// Vue 1 — Budget : en haut 3 pages (budget du jour, mois réel vs budget, budget prévu par catégorie),
// puis les catégories ; chaque élément s'ouvre pour le détail.
import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, motion, useMotionValue } from 'framer-motion';
import { AlertTriangle, CalendarCheck, ChevronDown, HandCoins, Lock, Pencil } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAxisSwipe } from '@/budget/useAxisSwipe';
import { useBudgetUI } from '@/budget/useBudgetUI';
import { euroShort } from '@/budget/format';
import { useHaptics } from '@/hooks/useHaptics';
import type { useBudgetData } from '@/budget/useBudgetData';
import { ArcGauge, Donut } from './charts';
import { CatIcon } from './parts';
import { splitByCategory } from '@/budget/compute';
import { LateItems } from './LateItems';

type Data = ReturnType<typeof useBudgetData>;

export function BudgetView({ data, month, accent, onPlan }: { data: Data; month: string; accent: string; onPlan: () => void }) {
  const { res, plan, categories, list, openAdvances, today, main, mainProj } = data;
  const ui = useBudgetUI(s => s.set);
  const { vibrateLight } = useHaptics();
  const [showAll, setShowAll] = useState(false);
  const isCurrent = month === today.slice(0, 7);
  const inMonth = !!res && res.todayIndex >= 1 && res.todayIndex <= res.daysInMonth;
  // Budget démarré en cours de mois : toute l'enveloppe couvre la période du jour de début à la fin du mois
  const startDay = res ? Number(res.startDate.slice(8, 10)) : 1;
  const period = res && startDay > 1 ? `du ${startDay} au ${res.daysInMonth}` : null;
  // Jauge du mois : budget variable seulement (fixes et hors budget affichés à part, dessous)
  const monthSpent = res ? res.variableSpent : 0;
  const monthBudget = res ? res.variableBudgetFromStart : 0;
  const monthOver = !!res && monthBudget > 0 && monthSpent > monthBudget;
  const defaultPage = isCurrent && inMonth && !monthOver ? 0 : 1;
  const [page, setPage] = useState(defaultPage);
  useEffect(() => setPage(defaultPage), [month, defaultPage]);

  // Catégories : le budget se compare au variable ; fixes et hors budget s'affichent à part
  const rows = useMemo(() => Object.entries(splitByCategory(list, plan?.budgets, plan?.strict)).map(([id, c]) => ({ id, ...c }))
    .sort((a, b) => b.spent + b.advance - a.spent - a.advance || b.budget - a.budget), [list, plan]);
  const catOf = (id: string) => categories.find(c => c.id === id);

  // Alerte de découvert : le compte courant (solde réel + à venir) passera sous sa limite
  const overdraft = isCurrent && mainProj?.overdraftFrom && mainProj.gap >= 1 ? mainProj.overdraftFrom : null;
  const advancesTotal = openAdvances.reduce((a, m) => a + m.amount, 0);

  const pages = [
    // A — Budget du jour
    <div key="day" className="px-2 pb-1">
      {!res ? <NoPlan onPlan={onPlan} accent={accent} month={month} /> : !inMonth || !isCurrent ? (
        <p className="py-16 text-center text-[17px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Budget du jour : seulement pour aujourd'hui</p>
      ) : monthOver ? (
        <div className="py-12 text-center">
          <p className="text-[19px] font-bold" style={{ color: 'var(--text-primary)' }}>Budget quotidien indisponible</p>
          <p className="mt-1 text-[15px]" style={{ color: '#FF453A' }}>Budget mensuel dépassé</p>
        </div>
      ) : (
        <ArcGauge ratio={res.dailyBudget > 0 ? res.spentToday / res.dailyBudget : res.spentToday > 0 ? 2 : 0}
          center={euroShort(Math.abs(res.leftToday))} sub={res.leftToday < 0 ? 'Dépassé aujourd’hui' : 'Reste aujourd’hui'}
          left={[euroShort(res.spentToday), "Dépensé aujourd'hui"]} right={[euroShort(res.dailyBudget), 'Budget du jour']}
          onClick={() => { vibrateLight(); ui({ today: true }); }} />
      )}
    </div>,
    // B — Mois : réel vs budget
    <div key="month" className="px-2 pb-1">
      {!res ? <NoPlan onPlan={onPlan} accent={accent} month={month} /> : (
        <ArcGauge ratio={monthBudget > 0 ? monthSpent / monthBudget : 0}
          center={euroShort(Math.abs(monthBudget - monthSpent))}
          sub={monthOver ? 'Dépassé' : inMonth ? `≈ ${euroShort(Math.max(0, (monthBudget - monthSpent) / Math.max(1, res.daysInMonth - res.todayIndex + 1)))}/jour` : 'Reste'}
          left={[euroShort(monthSpent), 'Dépensé ce mois']} right={[euroShort(monthBudget), period ? `Du ${startDay} au ${res.daysInMonth}` : 'Budget du mois']}
          onClick={() => { vibrateLight(); ui({ monthInfo: month }); }} />
      )}
      {res && (res.fixedSpent > 0 || res.offBudgetSpent > 0 || res.fixed.length > 0) && (
        <div className="-mt-1 flex justify-center gap-1.5 pb-1 text-[13px] font-semibold tabular-nums">
          <button type="button" onClick={() => { vibrateLight(); ui({ fixed: month }); }} className="rounded-full px-2.5 py-1.5" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
            + fixes {euroShort(res.fixedSpent)}
          </button>
          {res.offBudgetSpent > 0 && (
            <button type="button" onClick={() => { vibrateLight(); ui({ txList: { title: 'Hors budget du jour', month, offBudget: true } }); }} className="rounded-full px-2.5 py-1.5" style={{ backgroundColor: '#FF9F0A1F', color: '#FF9F0A' }}>
              hors budget {euroShort(res.offBudgetSpent)}
            </button>
          )}
        </div>
      )}
    </div>,
    // C — Budget prévu par catégorie
    <div key="plan" className="flex h-full flex-col justify-center px-2 pb-1">
      {!plan ? <NoPlan onPlan={onPlan} accent={accent} month={month} /> : (
        <div className="flex items-center gap-3 py-3">
          <div className="w-[48%]">
            <Donut labels={false} size={150} thickness={22}
              slices={Object.entries(plan.budgets).filter(([, v]) => v > 0).map(([id, v]) => ({ id, value: v, color: catOf(id)?.color ?? '#8E8E93', label: catOf(id)?.name ?? '' }))}
              onPick={id => { vibrateLight(); ui({ category: { id, month } }); }} />
          </div>
          <button type="button" onClick={onPlan} className="flex-1 text-left">
            <span className="block text-[14px]" style={{ color: 'var(--text-secondary)' }}>{period ? `Budget ${period}` : 'Mensuel'}</span>
            <span className="flex items-center gap-1.5 text-[30px] font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {euroShort(res?.variableBudget ?? Object.values(plan.budgets).reduce((a, b) => a + (b || 0), 0))}
              <Pencil size={16} style={{ color: 'var(--text-secondary)' }} />
            </span>
            {res && <span className="block text-[14px]" style={{ color: 'var(--text-secondary)' }}>≈ {euroShort(res.baseDaily)}/jour</span>}
            {res && period && (
              <span className="mt-1 block text-[13px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Commencé le {startDay} : l'enveloppe entière sur {res.daysInMonth - startDay + 1} jours
              </span>
            )}
          </button>
        </div>
      )}
    </div>,
  ];

  return (
    <div className="space-y-4 px-4 pb-32 pt-2">
      <div className="rounded-2xl pt-2" style={{ backgroundColor: 'var(--bg-card)' }}>
        <Carousel index={page} onChange={i => { vibrateLight(); setPage(i); }}>{pages}</Carousel>
        <div className="flex justify-center gap-2 pb-3">
          {pages.map((_, i) => (
            <button key={i} type="button" aria-label={`Page ${i + 1}`} onClick={() => setPage(i)} className="h-2 rounded-full transition-all"
              style={{ width: page === i ? 18 : 8, backgroundColor: page === i ? accent : 'var(--text-secondary)', opacity: page === i ? 1 : 0.35 }} />
          ))}
        </div>
      </div>

      {overdraft && main && mainProj?.low && (
        <button type="button" onClick={() => ui({ account: main.id })} className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left"
          style={{ backgroundColor: '#FF453A1F', border: '1px solid #FF453A55' }}>
          <AlertTriangle size={22} color="#FF453A" className="flex-shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {mainProj.overdrawnNow ? 'À découvert' : 'Découvert prévu'}
            </span>
            <span className="block truncate text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              {mainProj.overdrawnNow
                ? `Solde ${euroShort(mainProj.nowBalance)}${mainProj.limit > 0 ? ` · limite ${euroShort(mainProj.limit)}` : ''}`
                : `${overdraft === today ? "Dès aujourd'hui" : `Dès le ${format(parseISO(overdraft), 'd MMM', { locale: fr })}`}${mainProj.limit > 0 ? ` · limite ${euroShort(mainProj.limit)}` : ''}`}
            </span>
          </span>
          <span className="flex-shrink-0 text-right">
            <span className="block whitespace-nowrap text-[12px]" style={{ color: 'var(--text-secondary)' }}>Point bas {format(parseISO(mainProj.low.date), 'd MMM', { locale: fr })}</span>
            <span className="block whitespace-nowrap text-[16px] font-bold tabular-nums" style={{ color: '#FF453A' }}>{euroShort(mainProj.low.amount)}</span>
          </span>
        </button>
      )}

      {res && <LateItems items={res.late} categories={categories} />}

      {advancesTotal > 0 && isCurrent && (
        <button type="button" onClick={() => ui({ txList: { title: 'Avances à récupérer', month, advance: true } })}
          className="flex w-full items-center gap-3 rounded-2xl p-3.5 text-left" style={{ backgroundColor: 'var(--bg-card)' }}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full" style={{ backgroundColor: '#FF9F0A' }}><HandCoins size={20} color="#fff" /></span>
          <span className="flex-1 text-[16px] font-medium" style={{ color: 'var(--text-primary)' }}>Avances à récupérer</span>
          <span className="text-[16px] font-bold tabular-nums" style={{ color: '#FF9F0A' }}>{euroShort(advancesTotal)}</span>
        </button>
      )}

      {rows.length > 0 ? (
        <div className="rounded-2xl p-1.5" style={{ backgroundColor: 'var(--bg-card)' }}>
          {rows.filter(r => showAll || r.spent > 0 || r.advance > 0).map(r => {
            const c = catOf(r.id);
            const ratio = r.budget > 0 ? r.variable / r.budget : 0;
            const color = r.budget > 0 && ratio > 1 ? '#FF453A' : r.budget > 0 && ratio >= 0.8 ? '#FF9F0A' : c?.color ?? '#8E8E93';
            const extra = [r.fixed > 0 && `${euroShort(r.fixed)} fixe`, r.offBudget > 0 && `${euroShort(r.offBudget)} hors budget`, r.advance > 0 && `${euroShort(r.advance)} d'avance${r.advance > 1 ? 's' : ''}`].filter(Boolean) as string[];
            const main = r.budget > 0 ? r.variable : r.spent;
            return (
              <button key={r.id} type="button" onClick={() => { vibrateLight(); ui({ category: { id: r.id, month } }); }}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left">
                <CatIcon category={c} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1 truncate text-[16px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      {c?.name ?? 'Autre'}{r.strict && <Lock size={12} style={{ color: 'var(--text-secondary)' }} />}
                    </span>
                    <span className="whitespace-nowrap text-[16px] font-semibold tabular-nums" style={{ color: ratio > 1 ? '#FF453A' : 'var(--text-primary)' }}>
                      {r.budget > 0 || r.variable > 0 ? euroShort(main) : euroShort(r.spent)}{r.budget > 0 && <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}> / {euroShort(r.budget)}</span>}
                    </span>
                  </span>
                  {(r.budget > 0 || r.variable > 0) && (
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-secondary)' }}>
                      <span className="block h-full rounded-full" style={{ width: `${r.budget > 0 ? Math.min(100, Math.max(r.variable ? 3 : 0, ratio * 100)) : 100}%`, backgroundColor: color, opacity: r.budget > 0 ? 1 : 0.35 }} />
                    </span>
                  )}
                  {extra.length > 0 && (
                    <span className="mt-1 block truncate text-[12px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {r.budget > 0 || r.variable > 0 ? `+ ${extra.join(' · ')}` : extra.join(' · ')}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          {rows.some(r => r.spent === 0 && r.advance === 0) && (
            <button type="button" onClick={() => setShowAll(v => !v)} className="flex w-full items-center justify-center gap-1 py-2 text-[14px] font-semibold" style={{ color: accent }}>
              {showAll ? 'Masquer les catégories sans dépense' : `+ ${rows.filter(r => r.spent === 0).length} catégories`}
              <ChevronDown size={15} style={{ transform: showAll ? 'rotate(180deg)' : 'none' }} />
            </button>
          )}
        </div>
      ) : !res && (
        <p className="py-6 text-center text-[15px]" style={{ color: 'var(--text-secondary)' }}>Touche + pour noter une dépense.</p>
      )}
    </div>
  );
}

function NoPlan({ onPlan, accent, month }: { onPlan: () => void; accent: string; month: string }) {
  return (
    <button type="button" onClick={onPlan} className="flex w-full flex-col items-center gap-2 py-10">
      <CalendarCheck size={34} color={accent} />
      <span className="text-[18px] font-bold first-letter:uppercase" style={{ color: 'var(--text-primary)' }}>Prépare {format(parseISO(`${month}-01`), 'MMMM', { locale: fr })}</span>
      <span className="text-[14px]" style={{ color: 'var(--text-secondary)' }}>Recettes, fixes et budget par catégorie</span>
    </button>
  );
}

/** Pages qu'on fait glisser dans l'encart (le geste ne change pas de vue) */
function Carousel({ index, onChange, children }: { index: number; onChange: (i: number) => void; children: React.ReactNode[] }) {
  const box = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const st = useRef({ index, onChange, n: children.length });
  st.current = { index, onChange, n: children.length };
  const w = () => box.current?.clientWidth ?? 340;
  useEffect(() => { void animate(x, -index * w(), { type: 'spring', stiffness: 420, damping: 40 }); }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  useAxisSwipe(box, {
    onMove: dx => { const { index: i, n } = st.current; const edge = (i === 0 && dx > 0) || (i === n - 1 && dx < 0); x.set(-i * w() + (edge ? dx * 0.25 : dx)); },
    onEnd: (dx, v) => {
      const { index: i, n, onChange: go } = st.current;
      const t = Math.max(0, Math.min(n - 1, dx < -50 || v < -0.4 ? i + 1 : dx > 50 || v > 0.4 ? i - 1 : i));
      if (t !== i) go(t); else void animate(x, -i * w(), { type: 'spring', stiffness: 420, damping: 40 });
    },
  });
  return (
    <div ref={box} data-own-swipe className="overflow-hidden">
      <motion.div className="flex" style={{ x, width: `${children.length * 100}%` }}>
        {children.map((c, i) => <div key={i} style={{ width: `${100 / children.length}%` }}>{c}</div>)}
      </motion.div>
    </div>
  );
}
