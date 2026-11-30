import { Navigate, Outlet } from 'react-router';

import { paths } from '@/app/paths';
import { BillingBlockedScreen } from '@/features/billing/components/billing-blocked-screen';

import { useBusinesses } from './use-business';

/**
 * Sin negocio no hay nada que mostrar en el dashboard: al onboarding. Bloqueado por falta de pago,
 * en lugar del dashboard se muestra que se comunique con administración (y sus pagos).
 */
export function RequireBusiness() {
  const { current } = useBusinesses();

  if (current === null) return <Navigate to={paths.onboarding} replace />;
  if (current.billingBlocked) return <BillingBlockedScreen business={current} />;

  return <Outlet />;
}
