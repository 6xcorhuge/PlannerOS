// Le calcul du budget : tout est recalculé à partir des faits (plan + mouvements).
import { getDaysInMonth } from 'date-fns';
import type { MonthPlan, Movement, PlanLine } from './types';

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PlannedState { line: PlanLine; date: string; status: 'matched' | 'done' | 'upcoming'; movement?: Movement }

export interface MonthResult {
  daysInMonth: number;
  /** Jour du mois aujourd'hui (1..n), 0 si le mois n'a pas commencé, n+1 s'il est fini */
  todayIndex: number;
  variableBudget: number;
  plannedIncome: number;
  plannedFixed: number;
  savingsPlanned: number;
  /** Épargne qui reste après les dépassements (au-delà du budget variable total) */
  savingsNow: number;
  baseDaily: number;
  /** Budget du jour (réduit en cas de dépassement) */
  dailyBudget: number;
  reduced: boolean;
  spentToday: number;
  /** Ce qui reste pour aujourd'hui (négatif = dépassé) */
  leftToday: number;
  /** Cagnotte des économies des jours précédents (après dépassement du jour et grosses dépenses) */
  bonus: number;
  variableSpent: number;
  offBudgetSpent: number;
  advances: number;
  incomes: PlannedState[];
  fixed: PlannedState[];
  /** Recettes et dépenses réellement passées (mouvements + lignes prévues dont la date est passée) */
  incomeDone: number;
  expenseDone: number;
  incomeUpcoming: number;
  fixedUpcoming: number;
  startMoney: number;
  moneyNow: number;
  projectedEnd: number;
  byCategory: Record<string, { spent: number; budget: number; strict: boolean }>;
}

export const dateInMonth = (month: string, day: number) => {
  const n = getDaysInMonth(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1));
  return `${month}-${String(Math.min(Math.max(1, day), n)).padStart(2, '0')}`;
};

/** Une ligne prévue est-elle déjà saisie ? Même catégorie et (même libellé ou montant à ±15 %) */
function match(line: PlanLine, pool: Movement[]) {
  const t = line.title?.trim().toLowerCase();
  return pool.find(m => m.categoryId === line.categoryId &&
    ((t && m.title?.trim().toLowerCase() === t) || Math.abs(m.amount - line.amount) <= line.amount * 0.15));
}

export function computeMonth(plan: MonthPlan, movements: Movement[], today: string): MonthResult {
  const month = plan.month;
  const n = getDaysInMonth(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1));
  const tMonth = today.slice(0, 7);
  const todayIndex = tMonth < month ? 0 : tMonth > month ? n + 1 : Number(today.slice(8, 10));
  const todayStr = todayIndex >= 1 && todayIndex <= n ? today : null;

  const ms = movements.filter(m => m.date.startsWith(month) && m.type !== 'transfer');
  const expenses = ms.filter(m => m.type === 'expense');
  const isVariable = (m: Movement) => !m.fixed && !m.advance && !m.offBudget;

  const variableBudget = Object.values(plan.budgets).reduce((a, b) => a + (b || 0), 0);
  const plannedIncome = plan.incomes.reduce((a, l) => a + l.amount, 0);
  const plannedFixed = plan.fixed.reduce((a, l) => a + l.amount, 0);
  const savingsPlanned = plannedIncome - plannedFixed - variableBudget;
  const baseDaily = variableBudget / n;

  // Lignes prévues : saisies, passées (comptées d'office) ou à venir
  const states = (lines: PlanLine[], pool: Movement[]): PlannedState[] => {
    const left = [...pool];
    return lines.map(line => {
      const date = dateInMonth(month, line.day ?? 1);
      const m = match(line, left);
      if (m) { left.splice(left.indexOf(m), 1); return { line, date, status: 'matched', movement: m }; }
      return { line, date, status: date <= today ? 'done' : 'upcoming' };
    });
  };
  const incomes = states(plan.incomes, ms.filter(m => m.type === 'income'));
  const fixed = states(plan.fixed, expenses.filter(m => m.fixed));

  // Budget du jour, bonus, dépassement
  const variable = expenses.filter(isVariable);
  const elapsed = Math.min(Math.max(todayIndex - 1, 0), n);
  const spentBefore = variable.filter(m => Number(m.date.slice(8, 10)) <= elapsed).reduce((a, m) => a + m.amount, 0);
  const spentToday = todayStr ? variable.filter(m => m.date === todayStr).reduce((a, m) => a + m.amount, 0) : 0;
  const variableSpent = variable.reduce((a, m) => a + m.amount, 0);
  const offBudgetSpent = expenses.filter(m => m.offBudget && !m.advance).reduce((a, m) => a + m.amount, 0);
  const advances = expenses.filter(m => m.advance).reduce((a, m) => a + m.amount, 0);

  const diff = baseDaily * elapsed - spentBefore;
  const remainingDays = Math.max(n - elapsed, 1);
  let bonus = Math.max(diff, 0);
  const reduced = diff < 0;
  const dailyBudget = reduced ? Math.max(0, (variableBudget - spentBefore) / remainingDays) : baseDaily;
  // Le dépassement du jour puise d'abord dans le bonus, les grosses dépenses aussi
  const overToday = Math.max(spentToday - dailyBudget, 0);
  bonus = bonus - overToday - offBudgetSpent;
  const leftToday = dailyBudget - spentToday;
  // Au-delà du budget variable total (et du bonus), ça mord sur l'épargne
  const overTotal = Math.max(variableSpent + offBudgetSpent - variableBudget, 0);
  // Bonus épuisé : le reste (grosse dépense, dépassement) est pris sur l'épargne
  const savingsNow = savingsPlanned - Math.max(overTotal, -bonus, 0);
  bonus = Math.max(bonus, 0);

  // Argent
  const startMoney = plan.startBalance - Object.values(plan.cardOutstanding).reduce((a, b) => a + (b || 0), 0);
  const realIncome = ms.filter(m => m.type === 'income' && m.date <= today).reduce((a, m) => a + m.amount, 0);
  const realExpense = expenses.filter(m => m.date <= today).reduce((a, m) => a + m.amount, 0);
  const sum = (s: PlannedState[], st: PlannedState['status']) => s.filter(x => x.status === st).reduce((a, x) => a + x.line.amount, 0);
  const incomeDone = realIncome + sum(incomes, 'done');
  const expenseDone = realExpense + sum(fixed, 'done');
  const incomeUpcoming = sum(incomes, 'upcoming');
  const fixedUpcoming = sum(fixed, 'upcoming');
  const moneyNow = startMoney + incomeDone - expenseDone;
  // Projection : le reste du budget variable est dépensé d'ici la fin du mois
  const futureDays = todayIndex === 0 ? n : Math.max(n - todayIndex, 0);
  const variableLeft = todayIndex > n ? 0 : Math.max(leftToday, 0) * (todayIndex >= 1 ? 1 : 0) + dailyBudget * futureDays;
  const projectedEnd = moneyNow + incomeUpcoming - fixedUpcoming - variableLeft;

  const byCategory: MonthResult['byCategory'] = {};
  for (const [id, b] of Object.entries(plan.budgets)) byCategory[id] = { spent: 0, budget: b || 0, strict: plan.strict.includes(id) };
  for (const m of variable) {
    if (!m.categoryId) continue;
    byCategory[m.categoryId] ??= { spent: 0, budget: 0, strict: plan.strict.includes(m.categoryId) };
    byCategory[m.categoryId].spent += m.amount;
  }

  return {
    daysInMonth: n, todayIndex, variableBudget: r2(variableBudget), plannedIncome: r2(plannedIncome), plannedFixed: r2(plannedFixed),
    savingsPlanned: r2(savingsPlanned), savingsNow: r2(savingsNow), baseDaily: r2(baseDaily), dailyBudget: r2(dailyBudget), reduced,
    spentToday: r2(spentToday), leftToday: r2(leftToday), bonus: r2(bonus), variableSpent: r2(variableSpent), offBudgetSpent: r2(offBudgetSpent),
    advances: r2(advances), incomes, fixed, incomeDone: r2(incomeDone), expenseDone: r2(expenseDone), incomeUpcoming: r2(incomeUpcoming),
    fixedUpcoming: r2(fixedUpcoming), startMoney: r2(startMoney), moneyNow: r2(moneyNow), projectedEnd: r2(projectedEnd), byCategory,
  };
}

/** Totaux réels d'un mois passé, pour l'assistant (« le mois dernier ») */
export function monthTotals(movements: Movement[], month: string) {
  const byCat: Record<string, number> = {};
  const fixedMs: Movement[] = [];
  for (const m of movements) {
    if (!m.date.startsWith(month) || m.type === 'transfer' || m.advance || !m.categoryId) continue;
    if (m.type === 'expense' && m.fixed) fixedMs.push(m);
    else byCat[m.categoryId] = (byCat[m.categoryId] ?? 0) + m.amount;
  }
  return { byCat, fixedMs };
}
