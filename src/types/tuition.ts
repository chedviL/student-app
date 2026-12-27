export type TuitionCurrency = 'ILS' | 'USD';

export type TransactionType =
  | 'monthly_charge'
  | 'automatic_payment'
  | 'manual_payment'
  | 'manual_charge'
  | 'adjustment';

export type TransactionSource = 'automatic' | 'manual';

export type TuitionStatus = 'debt' | 'ok' | 'no_currency';

export interface TuitionTransaction {
  id: string;
  studentId: string;
  billingMonth: string;
  transactionDate: string;
  amount: number;
  currency: TuitionCurrency;
  transactionType: TransactionType;
  source: TransactionSource;
  note: string | null;
  createdAt: string;
  // Audit fields (added in migration v4)
  createdBy: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancellationReason: string | null;
}

export interface CancelTransactionRequest {
  transactionId: string;
  reason: string;
}

export interface UserProfile {
  id: string;
  displayName: string;
}

export interface TuitionBalance {
  studentId: string;
  currency: TuitionCurrency | null;
  currentBalance: number;
  status: TuitionStatus;
}

export interface TuitionMonthSummary {
  studentId: string;
  billingMonth: string;
  charges: number | null;
  credits: number | null;
  monthlyTotal: number;
  balanceAfterMonth: number;
  currency: TuitionCurrency;
}

export interface NewManualTransaction {
  studentId: string;
  billingMonth: string;
  transactionDate: string;
  amount: number;
  currency: TuitionCurrency;
  transactionType: TransactionType;
  note?: string;
}

/** The fields that can be changed in a manual transaction. */
export type ManualTransactionEdit = Partial<
  Pick<NewManualTransaction, 'amount' | 'transactionDate' | 'billingMonth' | 'transactionType' | 'note'>
>;

export interface AllBalancesSummary {
  debtors: number;
  ok: number;
  noCurrency: number;
  debtILS: number;   // sum of negative ILS balances (negative number)
  debtUSD: number;   // sum of negative USD balances (negative number)
}

export interface MonthAggregate {
  billingMonth: string;
  countStudents: number;
  chargesILS: number;
  chargesUSD: number;
  creditsILS: number;
  creditsUSD: number;
  countAutomatic: number;
  countManual: number;
}
