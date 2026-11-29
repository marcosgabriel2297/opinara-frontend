import { z } from 'zod';

import { t } from '@/i18n';

/** Mismos límites que `CreateCampaignDto` del backend. */
export const createCampaignSchema = z.object({
  name: z.string().trim().min(2, t.campaigns.validation.nameTooShort).max(120, t.campaigns.validation.nameTooLong),
  locationUrn: z.string().min(1, t.campaigns.validation.locationRequired),
});

export type CreateCampaignValues = z.infer<typeof createCampaignSchema>;
