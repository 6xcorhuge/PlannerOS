// Toutes les données calculées de l'onglet Budget pour un mois, partagées par les vues et les feuilles.
import { useEffect, useMemo, useState } from 'react';
import { useBudgetStore, selectCategories, selectMovements, selectPlan, selectOpenAdvances } from './useBudgetStore';
import { buildLedger, mainChecking, projectAccount, selectAccounts } from './accounts';
import { computeMonth } from './compute';
import { toLocalDateStr } from '@/lib/dateUtils';

/** Date du jour, mise à jour au passage de minuit (app restée ouverte) et au retour sur l'app */
function useToday() {
  const [today, setToday] = useState(toLocalDateStr);
  useEffect(() => {
    const check = () => setToday(t => (t === toLocalDateStr() ? t : toLocalDateStr()));
    const id = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, []);
  return today;
}

export function useBudgetData(month: string) {
  const items = useBudgetStore(s => s.items);
  const today = useToday();
  return useMemo(() => {
    const categories = selectCategories(items);
    const accounts = selectAccounts(items);
    const all = selectMovements(items);
    const list = all.filter(m => m.date.startsWith(month) && m.adjustDelta == null);
    const plan = selectPlan(items, month);
    const res = plan ? computeMonth(plan, all, today) : null;
    // Mois en cours (pour le solde prévu et le découvert, quel que soit le mois affiché)
    const thisMonth = today.slice(0, 7);
    const planNow = month === thisMonth ? plan : selectPlan(items, thisMonth);
    const resNow = month === thisMonth ? res : planNow ? computeMonth(planNow, all, today) : null;
    const ledger = buildLedger(accounts, all, today);
    const main = mainChecking(accounts);
    const mainProj = main ? projectAccount(main, accounts, ledger, resNow, today) : null;
    const openAdvances = selectOpenAdvances(items);
    return { items, today, categories, accounts, all, list, plan, res, planNow, resNow, ledger, main, mainProj, openAdvances };
  }, [items, month, today]);
}
