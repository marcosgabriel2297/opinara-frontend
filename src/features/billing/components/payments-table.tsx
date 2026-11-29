import { t } from '@/i18n';

import { type Payment } from '../api/schemas';
import { formatAmount, formatDay } from '../format';

/** El historial de pagos, del más reciente al más viejo. */
export function PaymentsTable({ payments }: { payments: Payment[] }) {
  const copy = t.billing.table;

  if (payments.length === 0) return <p className="text-muted-foreground text-sm">{copy.empty}</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] text-sm">
        <caption className="sr-only">{copy.caption}</caption>
        <thead>
          <tr className="text-muted-foreground border-b text-left">
            <th scope="col" className="py-2 pr-4 font-medium">
              {copy.paidAt}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              {copy.amount}
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              {copy.paidUntil}
            </th>
            <th scope="col" className="py-2 font-medium">
              {copy.note}
            </th>
          </tr>
        </thead>
        <tbody>
          {payments.map((payment) => (
            <tr key={payment.urn} className="border-b last:border-0">
              <td className="py-2.5 pr-4 whitespace-nowrap">{formatDay(payment.paidAt)}</td>
              <td className="py-2.5 pr-4 text-right whitespace-nowrap tabular-nums">{formatAmount(payment.amount)}</td>
              <td className="py-2.5 pr-4 whitespace-nowrap">{formatDay(payment.paidUntil)}</td>
              <td className="text-muted-foreground py-2.5">{payment.note ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
