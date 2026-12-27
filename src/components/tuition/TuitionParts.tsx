import { Loader2, Plus } from 'lucide-react';
import './Tuition.css';

/** Small parts shared by the tuition window and the tuition page. */

export function TuitionLoading() {
  return (
    <div className="tuition-loading">
      <Loader2 size={18} className="spin tuition-loading-icon" />
      טוען נתוני שכ"ל...
    </div>
  );
}

export function BalancePill({ state }: { state: 'debt' | 'ok' }) {
  return <span className={`balance-pill balance-pill--${state}`}>{state === 'debt' ? 'חייב' : 'תקין'}</span>;
}

export function AddPaymentButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="add-payment-btn" onClick={onClick}>
      <Plus size={15} />
      הוספת תשלום ידני
    </button>
  );
}
