import { z } from 'zod';

/** Un pago a Opinara, cargado por el equipo de Opinara. Las fechas son días (`YYYY-MM-DD`). */
export const paymentSchema = z.object({
  urn: z.string(),
  paidAt: z.string(),
  amount: z.number(),
  paidUntil: z.string(),
  note: z.string().nullable(),
});

export type Payment = z.infer<typeof paymentSchema>;

export const billingSchema = z.object({
  /** Hasta cuándo está pago; `null` sin pagos. */
  paidUntil: z.string().nullable(),
  upToDate: z.boolean(),
  /** Bloqueado por falta de pago: no entra al panel. */
  blocked: z.boolean(),
  blockedAt: z.string().nullable(),
  /** Del más reciente al más viejo. */
  payments: z.array(paymentSchema),
});

export type Billing = z.infer<typeof billingSchema>;
