import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { getAllBalances } from '../api/tuitionApi';
import PaymentsMonths from '../components/payments/PaymentsMonths';
import PaymentsOverview from '../components/payments/PaymentsOverview';
import type { BalancesState } from '../components/payments/PaymentsStudentRow';
import PaymentsStudentsTable from '../components/payments/PaymentsStudentsTable';
import PaymentsTransactions from '../components/payments/PaymentsTransactions';
import { useStudents } from '../context/StudentsContext';
import { usePersistentState } from '../hooks/usePersistentState';
import type { TuitionBalance } from '../types/tuition';
import '../components/payments/Payments.css';

type Tab = 'overview' | 'students' | 'transactions' | 'months';

const TABS: { key: Tab; label: string }[] = [
  { key: 'students', label: 'תלמידים' },
  { key: 'overview', label: 'סקירה' },
  { key: 'transactions', label: 'תנועות' },
  { key: 'months', label: 'חודשים' },
];

export default function PaymentsPage() {
  const navigate = useNavigate();
  const { students } = useStudents();
  const [tab, setTab] = usePersistentState<Tab>('view:payments:tab', 'students');
  const [balances, setBalances] = useState<TuitionBalance[]>([]);
  const [balancesState, setBalancesState] = useState<BalancesState>('loading');

  const loadBalances = useCallback(() => {
    getAllBalances()
      .then((list) => {
        setBalances(list);
        setBalancesState('ready');
      })
      .catch(() => setBalancesState('error'));
  }, []);

  useEffect(() => { loadBalances(); }, [loadBalances]);

  return (
    <motion.div className="search-page with-navbar pay-page" initial={false} animate={{ opacity: 1 }}>
      <div className="search-shell pay-shell">
        <div className="pay-header">
          <button className="pay-home-link" onClick={() => navigate('/')}>
            <ArrowRight size={16} />
            דף הבית
          </button>
          <h1 className="pay-title">ניהול תשלומים ושכר לימוד</h1>
        </div>

        <div className="pay-tabs">
          {TABS.map(({ key, label }) => (
            <button key={key} className={`pay-tab${tab === key ? ' pay-tab--active' : ''}`} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </div>

        <div className="pay-content">
          {tab === 'overview' && <PaymentsOverview students={students} onRefreshNeeded={loadBalances} />}
          {tab === 'students' && (
            <PaymentsStudentsTable
              students={students}
              balances={balances}
              balancesState={balancesState}
              onRefreshNeeded={loadBalances}
            />
          )}
          {tab === 'transactions' && <PaymentsTransactions students={students} />}
          {tab === 'months' && <PaymentsMonths />}
        </div>
      </div>
    </motion.div>
  );
}
