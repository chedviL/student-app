import type { Balances } from '../../hooks/useBalances';
import { balanceKind, balanceText } from '../../utils/tuitionBalance';

interface Props {
  personId: string;
  balances: Balances;
  /** The person's price: a 0 balance without a price means "no data" */
  price: string;
  /** Each table has its own colors: db = students, al = alumni */
  palette: 'db' | 'al';
}

/** The tuition state of one person, as a colored tag in the table. */
export function BalanceBadge({ personId, balances, price, palette }: Props) {
  if (balances === 'loading') return <span>...</span>;
  if (balances === 'error') return <span title="היתרה לא נטענה">לא נטען</span>;
  const balance = balances.get(personId);
  return (
    <span className={`${palette}-balance ${palette}-balance--${balanceKind(balance, price)}`}>
      {balanceText(balance, price)}
    </span>
  );
}
