import { useState, useEffect, useCallback } from 'react';
import {
  getStudentBalance,
  getStudentMonthlyHistory,
  getMonthTransactions,
  addManualTransaction,
  updateManualTransaction,
  cancelTransaction,
  setStudentCurrency,
  setAlumniCurrency,
} from '../api/tuitionApi';
import type { TxWithAuditNames } from '../api/transactionNames';
import { loadErrorMessage } from '../utils/dbErrors';
import type {
  TuitionBalance,
  TuitionMonthSummary,
  NewManualTransaction,
  ManualTransactionEdit,
  TuitionCurrency,
} from '../types/tuition';

export function useStudentTuition(studentId: string, isAlumni = false) {
  const [balance, setBalance] = useState<TuitionBalance | null>(null);
  const [history, setHistory] = useState<TuitionMonthSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError('');
    try {
      const [bal, hist] = await Promise.all([
        getStudentBalance(studentId),
        getStudentMonthlyHistory(studentId),
      ]);
      setBalance(bal);
      setHistory(hist);
    } catch (e) {
      setError(loadErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => { load(); }, [load]);

  const addTransaction = useCallback(async (tx: NewManualTransaction) => {
    await addManualTransaction(tx);
    await load();
  }, [load]);

  const editTransaction = useCallback(async (
    id: string,
    fields: ManualTransactionEdit
  ) => {
    await updateManualTransaction(id, fields);
    await load();
  }, [load]);

  const cancelTx = useCallback(async (id: string, reason: string) => {
    await cancelTransaction(id, reason);
    await load();
  }, [load]);

  const updateCurrency = useCallback(async (currency: TuitionCurrency | null) => {
    if (!studentId) return;
    if (isAlumni) {
      await setAlumniCurrency(studentId, currency);
    } else {
      await setStudentCurrency(studentId, currency);
    }
    await load();
  }, [studentId, isAlumni, load]);

  return { balance, history, loading, error, refresh: load, addTransaction, editTransaction, cancelTx, updateCurrency };
}

/** Transactions of one month. Used by a component that is mounted when the month is opened. */
export function useMonthTransactions(studentId: string, billingMonth: string) {
  const [transactions, setTransactions] = useState<TxWithAuditNames[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true; // an answer that arrives after the month was closed is dropped
    getMonthTransactions(studentId, billingMonth)
      .then((list) => { if (active) setTransactions(list); })
      .catch((e) => { if (active) setError(loadErrorMessage(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [studentId, billingMonth]);

  return { transactions, loading, error };
}
