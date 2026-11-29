import { ErrorState } from '@/components/error-state';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { t } from '@/i18n';

import { useBilling } from '../queries';
import { BillingBadge, BillingSummary } from './billing-status';
import { PaymentsTable } from './payments-table';

/** Estado y pagos del negocio. Va en la pantalla de pagos y en la de bloqueo. */
export function BillingCard({ businessUrn }: { businessUrn: string }) {
  const billingQuery = useBilling(businessUrn);
  const billing = billingQuery.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle asChild className="flex flex-wrap items-center gap-2">
          <h2>
            {t.billing.title}
            {billing !== undefined && <BillingBadge billing={billing} />}
          </h2>
        </CardTitle>
        <CardDescription>{t.billing.description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        {billingQuery.isPending && <Spinner label={t.common.loading} />}
        {billingQuery.isError && <ErrorState error={billingQuery.error} onRetry={() => void billingQuery.refetch()} />}
        {billing !== undefined && (
          <>
            <BillingSummary billing={billing} />
            <PaymentsTable payments={billing.payments} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
