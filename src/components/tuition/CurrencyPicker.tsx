import { Loader2 } from 'lucide-react';
import type { TuitionCurrency } from '../../types/tuition';
import { CURRENCY_LABEL } from '../../utils/tuitionFormat';
import './Tuition.css';

const CURRENCIES: TuitionCurrency[] = ['ILS', 'USD'];

export function CurrencyPicker({ currency, saving, onChange }: {
  currency: TuitionCurrency | null;
  saving: boolean;
  onChange: (currency: TuitionCurrency) => void;
}) {
  return (
    <div className="currency-picker">
      {currency && <span className="currency-picker-label">מטבע:</span>}
      {CURRENCIES.map((c) => (
        <button
          key={c}
          className={`currency-btn${currency === c ? ' currency-btn--selected' : ''}`}
          disabled={saving}
          onClick={() => onChange(c)}
        >
          {CURRENCY_LABEL[c]}
        </button>
      ))}
      {saving && <Loader2 size={13} className="spin currency-picker-spinner" />}
    </div>
  );
}
