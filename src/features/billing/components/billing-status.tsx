import { Badge } from '@/components/ui/badge';
import { t } from '@/i18n';

import { type Billing } from '../api/schemas';
import { formatDay } from '../format';
import { billingState } from '../state';

const VARIANT = { blocked: 'destructive', upToDate: 'success', overdue: 'warning', none: 'outline' } as const;

export function BillingBadge({ billing }: { billing: Billing }) {
  const state = billingState(billing);
  return <Badge variant={VARIANT[state]}>{t.billing.badge[state]}</Badge>;
}

/** Una línea: si está al día y hasta cuándo, o desde cuándo venció. */
export function BillingSummary({ billing }: { billing: Billing }) {
  const copy = t.billing.summary;
  const state = billingState(billing);
  const date = billing.paidUntil === null ? '' : formatDay(billing.paidUntil);

  if (state === 'none') return <p className="text-sm">{copy.none}</p>;
  if (state === 'upToDate') return <p className="text-sm">{copy.upToDate.replace('{date}', date)}</p>;
  if (state === 'overdue') return <p className="text-sm">{copy.overdue.replace('{date}', date)}</p>;
  return (
    <p className="text-sm">
      {billing.paidUntil === null ? copy.blockedNoPayments : copy.blocked.replace('{date}', date)}
    </p>
  );
}
