import { z } from 'zod';

export const campaignStatusSchema = z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']);
export type CampaignStatus = z.infer<typeof campaignStatusSchema>;

export const qrRequestStatusSchema = z.enum(['PENDING', 'IN_PROGRESS', 'DELIVERED']);
export type QrRequestStatus = z.infer<typeof qrRequestStatusSchema>;

/** El pedido del QR impreso. El QR y su link no llegan nunca al comercio: los prepara Opinara. */
export const qrRequestSchema = z.object({
  urn: z.string(),
  status: qrRequestStatusSchema,
  requestedAt: z.string(),
  statusChangedAt: z.string(),
});

export type QrRequest = z.infer<typeof qrRequestSchema>;

export const campaignSchema = z.object({
  urn: z.string(),
  name: z.string(),
  slug: z.string(),
  /** El QR apunta a una sucursal concreta: el link de Google es por sucursal. */
  locationUrn: z.string(),
  status: campaignStatusSchema,
  stats: z.object({
    /** Aperturas de la landing pública. */
    scans: z.number(),
    /**
     * Redirecciones hacia Google. El backend lo incrementa junto con `scans` en cada escaneo,
     * así que no es una medición distinta: se valida (es parte del contrato) pero no se muestra.
     */
    googleClicks: z.number(),
  }),
  /**
   * El pedido más reciente; `null` en campañas anteriores a los pedidos. Con `default`, un backend
   * anterior a los pedidos (que no lo manda) no rompe la respuesta: el frontend se puede publicar
   * antes que el backend.
   */
  qrRequest: qrRequestSchema.nullable().default(null),
  createdAt: z.string().optional(),
});

export type Campaign = z.infer<typeof campaignSchema>;

export const campaignsSchema = z.array(campaignSchema);

/**
 * Un QR listo para imprimir. Ya no lo usan las campañas (su QR lo imprime Opinara): queda para el QR
 * de alta de la tarjeta de sellos, que el comercio sí imprime.
 */
export const generatedQrSchema = z.object({
  targetUrl: z.string(),
  /** `data:image/png;base64,…`, listo para `<img>` y para descargar. */
  pngDataUrl: z.string(),
});

export type GeneratedQr = z.infer<typeof generatedQrSchema>;

export const scansByWeekSchema = z.object({
  /** De la semana más vieja a la actual; `week` es el lunes (`YYYY-MM-DD`) en la zona del negocio. */
  weeks: z.array(z.object({ week: z.string(), scans: z.number() })),
  /** Desde cuándo hay escaneos con fecha. Los anteriores están en el total pero no acá. */
  trackedSince: z.string().nullable(),
});

export type ScansByWeek = z.infer<typeof scansByWeekSchema>;
