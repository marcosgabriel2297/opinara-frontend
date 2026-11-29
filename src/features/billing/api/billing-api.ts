import { api } from '@/lib/http';

import { type Billing, billingSchema } from './schemas';

/** Pagos y estado. Cualquier miembro; anda también con el negocio bloqueado. */
export function getBilling(businessUrn: string): Promise<Billing> {
  return api.get(`/businesses/${encodeURIComponent(businessUrn)}/billing`, { schema: billingSchema });
}
