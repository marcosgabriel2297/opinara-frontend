import { type Billing } from './api/schemas';

/** Bloqueado manda; después, si tiene pagos, al día o vencido. */
export type BillingState = 'blocked' | 'upToDate' | 'overdue' | 'none';

export function billingState(billing: Pick<Billing, 'blocked' | 'upToDate' | 'paidUntil'>): BillingState {
  if (billing.blocked) return 'blocked';
  if (billing.paidUntil === null) return 'none';
  return billing.upToDate ? 'upToDate' : 'overdue';
}
