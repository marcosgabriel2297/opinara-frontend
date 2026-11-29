import { paths } from '@/app/paths';
import { PageHeader } from '@/components/page-header';
import { useCurrentBusiness } from '@/features/businesses/use-business';
import { legalEntity } from '@/features/legal/entity';
import { t } from '@/i18n';

import { BillingCard } from '../components/billing-card';

/** Los pagos del negocio y si está al día. Lo ve todo el equipo. */
export default function BillingRoute() {
  const business = useCurrentBusiness();
  const [before, after] = t.billing.contact.split('{email}');

  return (
    <>
      <PageHeader title={t.billing.title} back={{ to: paths.settings, label: t.nav.settings }} />
      <div className="grid max-w-3xl gap-4">
        <BillingCard businessUrn={business.urn} />
        <p className="text-muted-foreground text-sm">
          {before}
          <a className="underline underline-offset-4" href={`mailto:${legalEntity.contact}`}>
            {legalEntity.contact}
          </a>
          {after}
        </p>
      </div>
    </>
  );
}
