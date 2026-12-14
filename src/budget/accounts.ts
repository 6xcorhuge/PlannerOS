// Comptes (courant, épargne, espèces, cartes, investissement) et leur solde, recalculés à partir des faits.
// - Avant la v2, il n'y avait qu'un solde (celui du plan du mois) et des cartes : on en déduit des comptes
//   tant que l'utilisateur n'a rien modifié (rien n'est réécrit, les anciennes données restent intactes).
// - Une carte à débit immédiat : chaque achat sort tout de suite du compte débité.
// - Une carte à débit différé : les achats s'accumulent (montant dû), puis sont prélevés au jour du débit.
import { addMonths, format, getDaysInMonth, parseISO } from 'date-fns';
import type { Account, AccountKind, Card, MonthPlan, Movement, SyncItem } from './types';

type Items = Record<string, SyncItem>;

export const KIND_LABEL: Record<AccountKind, string> = {
  checking: 'Compte courant', savings: 'Épargne', cash: 'Espèces', card: 'Carte', invest: 'Investissement',
};
export const KIND_GROUP: Record<AccountKind, string> = {
  checking: 'Comptes courants', savings: 'Épargne', cash: 'Espèces', card: 'Cartes', invest: 'Investissement',
};
export const KIND_ORDER: AccountKind[] = ['checking', 'card', 'savings', 'cash', 'invest'];

const r2 = (n: number) => Math.round(n * 100) / 100;
export const MAIN_ID = 'acc-main';

function latestPlan(items: Items): MonthPlan | null {
  const keys = Object.keys(items).filter(k => k.startsWith('plan:') && !items[k].deleted && items[k].data).sort();
  const now = format(new Date(), 'yyyy-MM');
  const past = keys.filter(k => k.slice(5) <= now);
  const k = past[past.length - 1] ?? keys[0];
  return k ? (items[k].data as MonthPlan) : null;
}

/** Comptes de l'utilisateur ; sans comptes enregistrés, on les déduit du plan et des cartes d'avant */
export function selectAccounts(items: Items): Account[] {
  const v = items['cfg:accounts'];
  if (v && !v.deleted && Array.isArray(v.data)) return v.data as Account[];
  const plan = latestPlan(items);
  const cardsV = items['cfg:cards'];
  const cards = cardsV && !cardsV.deleted && Array.isArray(cardsV.data) ? (cardsV.data as Card[]) : [];
  const firstMv = Object.entries(items).filter(([k, x]) => k.startsWith('mv:') && !x.deleted && x.data)
    .map(([, x]) => (x.data as Movement).date).sort()[0];
  const startDate = plan ? (plan.startDate && plan.startDate.startsWith(plan.month) ? plan.startDate : `${plan.month}-01`) : firstMv ?? format(new Date(), 'yyyy-MM-dd');
  const main: Account = {
    id: MAIN_ID, name: 'Compte courant', kind: 'checking', bank: null, startBalance: plan?.startBalance ?? 0, startDate,
    limit: plan?.overdraft ?? null, isDefault: !cards.length,
  };
  return [main, ...cards.map((c, i): Account => ({
    id: c.id, name: c.name || 'Carte', kind: 'card', bank: null, deferred: c.deferred, debitDay: c.debitDay,
    payFrom: MAIN_ID, startBalance: c.deferred ? -(plan?.cardOutstanding?.[c.id] ?? 0) : 0, startDate, isDefault: i === 0,
  }))];
}

/** Cartes au format d'avant (pour le calcul du budget du mois) */
export function cardsFromAccounts(accounts: Account[]): Card[] {
  return accounts.filter(a => a.kind === 'card' && !a.hidden).map(a => ({ id: a.id, name: a.name, deferred: !!a.deferred, debitDay: a.debitDay }));
}

export const defaultAccount = (accounts: Account[]) => accounts.find(a => a.isDefault && !a.hidden) ?? accounts.find(a => a.kind === 'checking') ?? accounts[0] ?? null;
const mainChecking = (accounts: Account[]) => accounts.find(a => a.kind === 'checking') ?? accounts[0] ?? null;

/** Compte d'une opération (les anciennes n'ont qu'une carte, ou rien) */
export function accountOf(m: Movement, accounts: Account[]): string | null {
  const id = m.accountId ?? (m.type === 'expense' ? m.cardId : null);
  if (id && accounts.some(a => a.id === id)) return id;
  // Avant la v2 : « Virement / espèces » (cardId null) = le compte courant
  if (m.type === 'expense' && m.cardId === null && !m.accountId) return mainChecking(accounts)?.id ?? null;
  return (m.type === 'expense' ? defaultAccount(accounts) : mainChecking(accounts))?.id ?? null;
}

/** Jour de débit d'une carte pour un mois AAAA-MM */
const debitDate = (month: string, day: number | 'last') => {
  const n = getDaysInMonth(parseISO(`${month}-01`));
  return `${month}-${String(day === 'last' ? n : Math.min(day, n)).padStart(2, '0')}`;
};

export interface LedgerEvent { date: string; account: string; delta: number; movement?: Movement; kind: 'movement' | 'debit' | 'adjust' | 'transfer' }
export interface Ledger {
  events: LedgerEvent[];
  balance: (accountId: string, upTo?: string) => number;
  /** Prochain prélèvement des cartes à débit différé */
  nextDebits: { card: Account; date: string; amount: number; payFrom: string | null }[];
}

/** Toutes les opérations, ramenées en mouvements d'argent par compte (débits de carte compris) */
export function buildLedger(accounts: Account[], movements: Movement[], today: string): Ledger {
  const byId = new Map(accounts.map(a => [a.id, a]));
  const events: LedgerEvent[] = [];
  const push = (date: string, account: string | null | undefined, delta: number, kind: LedgerEvent['kind'], movement?: Movement) => {
    const a = account ? byId.get(account) : null;
    if (!a || date < a.startDate || !delta) return;
    events.push({ date, account: a.id, delta, kind, movement });
  };
  for (const m of movements) {
    if (m.adjustDelta != null) { push(m.date, m.accountId, m.adjustDelta, 'adjust', m); continue; }
    if (m.type === 'transfer') {
      if (m.accountId && m.toAccountId) { push(m.date, m.accountId, -m.amount, 'transfer', m); push(m.date, m.toAccountId, m.amount, 'transfer', m); }
      continue;
    }
    const id = accountOf(m, accounts);
    const a = id ? byId.get(id) : null;
    if (!a) continue;
    if (m.type === 'income') { push(m.date, a.id, m.amount, 'movement', m); continue; }
    // Dépense : une carte immédiate débite le compte relié, une carte différée accumule le dû
    if (a.kind === 'card' && !a.deferred && a.payFrom) push(m.date, a.payFrom, -m.amount, 'movement', m);
    else push(m.date, a.id, -m.amount, 'movement', m);
  }
  // Débits des cartes différées, mois par mois depuis leur départ
  const nextDebits: Ledger['nextDebits'] = [];
  for (const c of accounts.filter(a => a.kind === 'card' && a.deferred && a.debitDay)) {
    let month = c.startDate.slice(0, 7);
    let owed = -c.startBalance;
    const cardEvents = events.filter(e => e.account === c.id).sort((x, y) => x.date.localeCompare(y.date));
    let i = 0;
    for (let guard = 0; guard < 240; guard++) {
      const d = debitDate(month, c.debitDay!);
      if (d > c.startDate) {
        // Prélèvement en début de mois (jour ≤ 15) : les achats du mois précédent ; sinon ceux d'avant le jour du débit
        const cut = c.debitDay !== 'last' && c.debitDay! <= 15 ? `${month}-01` : d;
        while (i < cardEvents.length && cardEvents[i].date < cut) owed -= cardEvents[i++].delta;
        if (d > today) { if (owed > 0.005) nextDebits.push({ card: c, date: d, amount: r2(owed), payFrom: c.payFrom ?? null }); break; }
        if (owed > 0.005) {
          events.push({ date: d, account: c.id, delta: owed, kind: 'debit' });
          if (c.payFrom && byId.has(c.payFrom) && d >= byId.get(c.payFrom)!.startDate) events.push({ date: d, account: c.payFrom, delta: -owed, kind: 'debit' });
        }
        owed = 0;
      }
      month = format(addMonths(parseISO(`${month}-01`), 1), 'yyyy-MM');
    }
  }
  events.sort((x, y) => x.date.localeCompare(y.date));
  return {
    events, nextDebits,
    balance: (accountId, upTo = today) => {
      const a = byId.get(accountId);
      if (!a) return 0;
      return r2(a.startBalance + events.reduce((s, e) => (e.account === accountId && e.date <= upTo ? s + e.delta : s), 0));
    },
  };
}

export interface Totals { have: number; owe: number; net: number }
export function totals(accounts: Account[], ledger: Ledger, upTo?: string): Totals {
  let have = 0, owe = 0;
  for (const a of accounts.filter(x => !x.hidden)) {
    const b = ledger.balance(a.id, upTo);
    if (b >= 0) have += b; else owe += b;
  }
  return { have: r2(have), owe: r2(owe), net: r2(have + owe) };
}

export interface MonthPoint { month: string; value: number; projected: boolean }

/**
 * Solde de fin de mois : les mois passés (réel), le mois en cours (aujourd'hui), puis 3 mois prévus.
 * La prévision du compte courant suit le budget du mois : recettes − fixes − budget variable.
 */
export function monthSeries(
  select: (upTo: string) => number, firstDate: string, today: string,
  forecast?: { endOfThisMonth: number; perMonth: number } | null, past = 12, ahead = 3,
): MonthPoint[] {
  const out: MonthPoint[] = [];
  const thisMonth = today.slice(0, 7);
  const first = firstDate.slice(0, 7);
  for (let k = past - 1; k >= 0; k--) {
    const m = format(addMonths(parseISO(`${thisMonth}-01`), -k), 'yyyy-MM');
    if (m < first) continue;
    const end = m === thisMonth ? today : debitDate(m, 'last');
    out.push({ month: m, value: select(end), projected: false });
  }
  if (forecast) {
    let v = forecast.endOfThisMonth;
    for (let k = 0; k <= ahead; k++) {
      const m = format(addMonths(parseISO(`${thisMonth}-01`), k), 'yyyy-MM');
      if (k > 0) v += forecast.perMonth;
      out.push({ month: m, value: r2(v), projected: true });
    }
  }
  return out;
}

/** Ce qui va arriver sur un compte d'ici la fin du mois (prévu dans le budget, débits de carte) */
export interface Upcoming { date: string; label: string; amount: number; kind: 'income' | 'fixed' | 'debit'; categoryId?: string; cardId?: string }
