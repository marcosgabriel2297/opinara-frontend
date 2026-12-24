import { z } from 'zod';

import { t } from '@/i18n';

const v = t.loyalty.validation;

/** Mismos límites que los DTO del backend. */
const reward = z.string().trim().min(2, v.rewardTooShort).max(80, v.rewardTooLong);
const stamps = z.number({ error: v.stampsRange }).int(v.stampsRange).min(2, v.stampsRange).max(20, v.stampsRange);
const terms = z.string().trim().max(500, v.termsTooLong);
const cooldown = z
  .number({ error: v.cooldownRange })
  .int(v.cooldownRange)
  .min(1, v.cooldownRange)
  .max(1440, v.cooldownRange);

export const MAX_MILESTONES = 10;

const milestone = z.object({
  /** Los que ya existen; uno nuevo va sin `id`. */
  id: z.string().optional(),
  stamps: z.number({ error: v.milestoneStamps }).int(v.milestoneStamps).min(1, v.milestoneStamps),
  description: reward,
  hidden: z.boolean(),
});

/** Los premios: los mismos campos al crear y al editar. */
const rewardFields = z.object({
  rewardDescription: reward,
  rewardHidden: z.boolean(),
  stampsRequired: stamps,
  milestones: z.array(milestone).max(MAX_MILESTONES),
  terms,
});
export type RewardValues = z.infer<typeof rewardFields>;

/** Los intermedios van antes del final y cada uno en su sello. */
function checkMilestones({ stampsRequired, milestones }: RewardValues, context: z.RefinementCtx) {
  milestones.forEach(({ stamps: at }, index) => {
    const message =
      at >= stampsRequired
        ? v.milestoneBeforeFinal
        : milestones.findIndex((other) => other.stamps === at) !== index
          ? v.milestoneRepeated
          : null;
    if (message !== null) context.addIssue({ code: 'custom', path: ['milestones', index, 'stamps'], message });
  });
}

export const createProgramSchema = rewardFields
  .extend({ locationUrn: z.string().min(1, v.locationRequired) })
  .superRefine(checkMilestones);
export type CreateProgramValues = z.infer<typeof createProgramSchema>;

export const editProgramSchema = rewardFields
  .extend({
    stampCooldownMinutes: cooldown,
  })
  .superRefine(checkMilestones);
export type EditProgramValues = z.infer<typeof editProgramSchema>;

const r = t.loyalty.reminderSettings;

/** Las variables del recordatorio: las mismas que acepta el backend (`config.Reminders.Placeholders`). */
export const REMINDER_PLACEHOLDERS = ['nombre', 'faltan', 'sellos', 'premio', 'negocio', 'sucursal'] as const;
const reminderPattern = new RegExp(`^(?:[^{}]|\\{(?:${REMINDER_PLACEHOLDERS.join('|')})\\})*$`);
const reminderMessage = z
  .string()
  .trim()
  .min(1, r.required)
  .max(500, r.tooLong)
  .regex(reminderPattern, r.unknownPlaceholder);

/** Mismos límites que `config.Reminders` del backend. */
export const INACTIVE_DAYS = { min: 7, max: 365 } as const;

export const reminderMessageSchema = z.object({
  message: reminderMessage,
  inactiveDays: z
    .number({ error: r.inactiveDaysRange })
    .int(r.inactiveDaysRange)
    .min(INACTIVE_DAYS.min, r.inactiveDaysRange)
    .max(INACTIVE_DAYS.max, r.inactiveDaysRange),
});
export type ReminderMessageValues = z.infer<typeof reminderMessageSchema>;

const s = t.loyalty.signup.validation;

/** El celular lo normaliza el backend (con o sin 0, 15 o +54): acá solo se pide que haya algo. */
export const signupSchema = z.object({
  name: z.string().trim().min(2, s.nameTooShort).max(80, s.nameTooLong),
  phone: z.string().trim().min(6, s.phoneRequired).max(30, s.phoneRequired),
  email: z.email(s.emailInvalid).max(254, s.emailInvalid).or(z.literal('')),
  acceptTerms: z.boolean().refine((value) => value, s.acceptRequired),
  marketing: z.boolean(),
  /** El campo trampa (ver `signup-route.tsx`). */
  trap: z.string(),
});
export type SignupValues = z.infer<typeof signupSchema>;
