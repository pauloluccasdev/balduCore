import { z } from 'zod';
import type { Config } from '../../config.js';
const messageSchema = z
  .object({
    to: z.email().max(160),
    subject: z
      .string()
      .trim()
      .min(1)
      .max(180)
      .refine((value) => !/[\u0000-\u001f\u007f]/.test(value)),
    text: z.string().max(20_000).optional(),
    html: z.string().max(60_000).optional(),
  })
  .strict()
  .refine((message) => Boolean(message.text?.trim() || message.html?.trim()));
export type EmailMessage = z.infer<typeof messageSchema>;
type EmailConfig = Pick<
  Config,
  'EMAIL_PROVIDER' | 'EMAIL_RELAY_URL' | 'EMAIL_RELAY_SECRET'
>;
export class EmailDeliveryError extends Error {
  constructor(
    readonly code:
      | 'EMAIL_DISABLED'
      | 'EMAIL_INVALID_MESSAGE'
      | 'EMAIL_REJECTED'
      | 'EMAIL_RESULT_UNKNOWN',
  ) {
    super(code);
  }
}
async function confirmed(response: Response) {
  if (response.status === 204) return true;
  if (
    response.status !== 200 ||
    !response.headers
      .get('content-type')
      ?.toLowerCase()
      .startsWith('application/json') ||
    !response.body
  )
    return false;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        return false;
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const parsed: unknown = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(data),
  );
  return Boolean(
    parsed &&
    typeof parsed === 'object' &&
    'ok' in parsed &&
    parsed.ok === true,
  );
}
// Uma chamada por intenção: timeout/5xx podem ter ocorrido após aceitação SMTP.
// A camada de convites deverá persistir intenção/contexto antes de habilitar envio.
export class LucxEmailRelay {
  constructor(
    private readonly config: EmailConfig,
    private readonly request: typeof fetch = fetch,
  ) {}
  async send(input: EmailMessage): Promise<{ status: 'accepted' }> {
    if (this.config.EMAIL_PROVIDER !== 'lucx-relay')
      throw new EmailDeliveryError('EMAIL_DISABLED');
    const parsed = messageSchema.safeParse(input);
    if (!parsed.success) throw new EmailDeliveryError('EMAIL_INVALID_MESSAGE');
    const { to, ...content } = parsed.data;
    let response: Response;
    try {
      response = await this.request(this.config.EMAIL_RELAY_URL, {
        method: 'POST',
        redirect: 'manual',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${this.config.EMAIL_RELAY_SECRET}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ to: [to.toLowerCase()], ...content }),
      });
    } catch {
      throw new EmailDeliveryError('EMAIL_RESULT_UNKNOWN');
    }
    if (
      response.status >= 400 &&
      response.status < 500 &&
      response.status !== 408
    ) {
      await response.body?.cancel().catch(() => {});
      throw new EmailDeliveryError('EMAIL_REJECTED');
    }
    try {
      if (await confirmed(response)) return { status: 'accepted' };
    } catch {
      /* Não ecoar corpo/resposta que pode conter dados sensíveis. */
    }
    await response.body?.cancel().catch(() => {});
    throw new EmailDeliveryError('EMAIL_RESULT_UNKNOWN');
  }
}
