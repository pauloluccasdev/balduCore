import { z } from 'zod';
export function paceSeconds(value: string) {
  const [minutes, seconds] = value.split(':').map(Number);
  return minutes * 60 + seconds;
}
const pace = z
  .string()
  .regex(/^\d{1,2}:[0-5]\d$/)
  .refine((s) => paceSeconds(s) > 0);
const fields = z.object({
  name: z.string().trim().min(1).max(100),
  sport: z.enum(['RUNNING', 'CYCLING', 'LAP_SWIMMING']),
  poolLength: z.number().positive().optional(),
  runSteps: z
    .array(
      z
        .object({
          meters: z.number().int().positive(),
          label: z.string().trim().min(1).max(100).optional(),
          phase: z
            .enum(['Aquecer', 'Moderado', 'Recuperar', 'Desaquecer'])
            .optional(),
          fast: pace,
          slow: pace,
          zone: z.string().max(50).optional(),
        })
        .refine((s) => paceSeconds(s.fast) <= paceSeconds(s.slow)),
    )
    .min(1)
    .max(100)
    .optional(),
  series: z
    .array(
      z.object({
        label: z.string().trim().max(100).optional(),
        reps: z.number().int().min(1).max(100),
        meters: z.number().int().positive(),
        rest: z.number().int().min(0).max(3600),
      }),
    )
    .min(1)
    .max(100)
    .optional(),
  steps: z
    .array(
      z.object({
        intensity: z.enum(['WARMUP', 'ACTIVE', 'RECOVERY', 'COOLDOWN']),
        minutes: z.number().int().min(1).max(600),
      }),
    )
    .max(100),
});
const validPool = (plan: z.infer<typeof fields>) =>
  plan.poolLength === undefined || plan.sport === 'LAP_SWIMMING';
const validSteps = (plan: z.infer<typeof fields>) =>
  plan.runSteps
    ? plan.sport === 'RUNNING' && !plan.series && !plan.steps.length
    : plan.series
      ? plan.sport === 'LAP_SWIMMING' &&
        plan.steps.length === 0 &&
        plan.series.reduce((sum, r) => sum + r.reps * (r.rest ? 2 : 1), 0) -
          (plan.series.at(-1)?.rest ? 1 : 0) <=
          100
      : plan.steps.length > 0;
const validMinutes = (plan: z.infer<typeof fields>) =>
  plan.sport !== 'LAP_SWIMMING' ||
  plan.steps.every((step) => step.minutes <= 59);
const message = { message: 'Cada etapa de natação deve ter até 59 minutos.' };
export const template = fields
  .strict()
  .refine(validPool)
  .refine(validSteps)
  .refine(validMinutes, message);
export const prescription = z
  .object({
    id: z.uuid(),
    name: fields.shape.name,
    date: z.iso.date(),
    ...fields.omit({ name: true }).shape,
  })
  .refine(validPool)
  .refine(validSteps)
  .refine(validMinutes, message);
