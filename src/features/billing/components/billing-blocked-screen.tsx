import { LogOutIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/use-auth';
import { type Business } from '@/features/businesses/api/schemas';
import { useBusinesses } from '@/features/businesses/use-business';
import { legalEntity } from '@/features/legal/entity';
import { t } from '@/i18n';

import { BillingCard } from './billing-card';

/**
 * Lo único que ve el equipo de un negocio bloqueado por falta de pago: que se comunique con
 * administración, y sus pagos. Los QR y la tarjeta de sellos de sus clientes siguen andando.
 */
export function BillingBlockedScreen({ business }: { business: Business }) {
  const copy = t.billing.blocked;
  const { businesses, select } = useBusinesses();
  const { logout } = useAuth();
  const others = businesses.filter((item) => item.urn !== business.urn);
  const [before, after] = copy.contact.split('{email}');

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-10 sm:py-16">
      <section aria-labelledby="blocked-title" className="grid gap-3">
        <p className="text-muted-foreground text-sm">{business.name}</p>
        <h1 id="blocked-title" className="font-display text-3xl tracking-tight">
          {copy.title}
        </h1>
        <p>
          {before}
          <a className="font-medium underline underline-offset-4" href={`mailto:${legalEntity.contact}`}>
            {legalEntity.contact}
          </a>
          {after}
        </p>
        <p className="text-muted-foreground text-sm">{copy.customers}</p>
      </section>

      <BillingCard businessUrn={business.urn} />

      <div className="flex flex-wrap items-center gap-3">
        {others.map((other) => (
          <Button
            key={other.urn}
            variant="outline"
            onClick={() => {
              select(other.urn);
            }}
          >
            {copy.switchTo.replace('{business}', other.name)}
          </Button>
        ))}
        <Button variant="ghost" onClick={logout}>
          <LogOutIcon aria-hidden />
          {t.nav.logout}
        </Button>
      </div>
    </main>
  );
}
