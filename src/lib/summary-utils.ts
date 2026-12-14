import type { DailySummary, Transaction } from '@/types/hotel';

export function createEmptyDailySummary(date: string): DailySummary {
  return {
    date,
    approvalStatus: 'pending',
    openingPettyCash: 0,
    totalPettyCashSpent: 0,
    totalCreditExpenses: 0,
    totalAdvancesCash: 0,
    totalAdvancesBankCard: 0,
    salesRestaurant: 0,
    salesPub: 0,
    salesEvent: 0,
    salesRoom: 0,
    totalIncome: 0,
    totalExpenses: 0,
    cashSalesTotal: 0,
    changeLogs: [],
  };
}

export interface ComputedDailyLedger {
  totalPettyCashSpent: number;
  totalCreditExpenses: number;
  totalAdvancesCash: number;
  totalAdvancesBankCard: number;
  salesRestaurant: number;
  salesPub: number;
  salesEvent: number;
  salesRoom: number;
  totalIncome: number;
  totalExpenses: number;
  cashSalesTotal: number;
}

export function computeDailyLedgerFromTransactions(
  dayTransactions: Transaction[]
): ComputedDailyLedger {
  const ledger: ComputedDailyLedger = {
    totalPettyCashSpent: 0,
    totalCreditExpenses: 0,
    totalAdvancesCash: 0,
    totalAdvancesBankCard: 0,
    salesRestaurant: 0,
    salesPub: 0,
    salesEvent: 0,
    salesRoom: 0,
    totalIncome: 0,
    totalExpenses: 0,
    cashSalesTotal: 0,
  };

  for (const tx of dayTransactions) {
    const amount = Number(tx.amount || 0);
    switch (tx.category) {
      case 'petty_cash':
        ledger.totalPettyCashSpent += amount;
        ledger.totalExpenses += amount;
        break;
      case 'credit_expense':
        ledger.totalCreditExpenses += amount;
        ledger.totalExpenses += amount;
        break;
      case 'advance':
        if (tx.paymentMethod === 'Cash') {
          ledger.totalAdvancesCash += amount;
        } else {
          ledger.totalAdvancesBankCard += amount;
        }
        break;
      case 'sale_restaurant':
        ledger.salesRestaurant += amount;
        ledger.totalIncome += amount;
        if (tx.paymentMethod === 'Cash') ledger.cashSalesTotal += amount;
        break;
      case 'sale_pub':
        ledger.salesPub += amount;
        ledger.totalIncome += amount;
        if (tx.paymentMethod === 'Cash') ledger.cashSalesTotal += amount;
        break;
      case 'sale_event':
        ledger.salesEvent += amount;
        ledger.totalIncome += amount;
        if (tx.paymentMethod === 'Cash') ledger.cashSalesTotal += amount;
        break;
      case 'sale_room':
        ledger.salesRoom += amount;
        ledger.totalIncome += amount;
        if (tx.paymentMethod === 'Cash') ledger.cashSalesTotal += amount;
        break;
    }
  }

  return ledger;
}
