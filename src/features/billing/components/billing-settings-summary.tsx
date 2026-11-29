import { ArrowRightIcon } from 'lucide-react';
import { Link } from 'react-router';

import { paths } from '@/app/paths';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { t } from '@/i18n';

import { useBilling } from '../queries';
import { BillingBadge, BillingSummary } from './billing-status';

/** En Configuración: si está al día, y el acceso al historial. */
export function BillingSettingsSummary({ businessUrn }: { businessUrn: string }) {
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
      </CardHeader>
      <CardContent className="grid gap-4">
        {billing !== undefined && <BillingSummary billing={billing} />}
        <div>
          <Button asChild variant="outline">
            <Link viewTransition to={paths.billing}>
              {t.billing.settingsAction}
              <ArrowRightIcon aria-hidden />
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
