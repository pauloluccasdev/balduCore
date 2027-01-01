import { z } from 'zod';
import { randomBytes } from 'node:crypto';
const schema = z.object({
  DATABASE_URL: z
    .string()
    .url()
    .refine((value) =>
      ['postgres:', 'postgresql:'].includes(new URL(value).protocol),
    ),
  EMAIL_PROVIDER: z.enum(['disabled', 'lucx-relay']).default('disabled'),
  EMAIL_RELAY_URL: z.string().default(''),
  EMAIL_RELAY_SECRET: z.string().default(''),
  GARMIN_PROVIDER: z.enum(['disabled', 'mock', 'personal']).default('disabled'),
  GARMIN_BUSINESS_CLIENT_ID: z.string().default(''),
  GARMIN_BUSINESS_CLIENT_SECRET: z.string().default(''),
  GARMIN_PERSONAL_API_KEY: z.string().default(''),
  GARMIN_PERSONAL_OWNER_COACH_ID: z.string().default(''),
  GARMIN_TOKEN_KEY: z.string().default(''),
  GARMIN_MOCK_SIGNING_KEY: z.string().default(''),
  GARMIN_QUEUE_NAMESPACE: z
    .string()
    .regex(/^[a-z0-9-]{1,50}$/)
    .default('balducore'),
  AUTH_MODE: z.enum(['google', 'demo', 'local']).default('google'),
  LOCAL_SETUP_ENABLED: z.enum(['true', 'false']).default('false'),
  APP_ORIGIN: z.string().url().default('http://127.0.0.1:3000'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_ALLOWED_EMAILS: z.string().default(''),
  GOOGLE_ALLOWED_SUBJECTS: z.string().default(''),
  AUTH_SECRET: z.string().default(''),
  SESSION_HOURS: z.coerce.number().int().min(1).max(24).default(8),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  API_HOST: z.string().trim().min(1).default('127.0.0.1'),
  LOG_LEVEL: z
    .enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace'])
    .default('info'),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
});
export type Config = z.infer<typeof schema>;
export function readConfig(environment: NodeJS.ProcessEnv): Config {
  const result = schema.safeParse(environment);
  if (!result.success) {
    // Nunca incluir valores das variáveis ou mensagens que ecoem credenciais.
    throw new Error(
      `Configuração inválida: ${[...new Set(result.error.issues.map((issue) => issue.path.join('.')))].join(', ')}`,
    );
  }
  const config = result.data;
  if (
    config.GARMIN_BUSINESS_CLIENT_ID ||
    config.GARMIN_BUSINESS_CLIENT_SECRET
  ) {
    if (
      !config.GARMIN_BUSINESS_CLIENT_ID ||
      !config.GARMIN_BUSINESS_CLIENT_SECRET ||
      !/^[A-Za-z0-9+/]{43}=$/.test(config.GARMIN_TOKEN_KEY) ||
      config.AUTH_MODE === 'demo' ||
      config.GARMIN_PROVIDER !== 'disabled'
    )
      throw new Error(
        'Configuração inválida: Garmin Business exige credenciais, chave de cifragem e modo exclusivo.',
      );
  }
  const origin = new URL(config.APP_ORIGIN);
  if (
    !['http:', 'https:'].includes(origin.protocol) ||
    origin.origin !== config.APP_ORIGIN ||
    (config.NODE_ENV === 'production' && origin.protocol !== 'https:')
  ) {
    throw new Error('Configuração inválida: APP_ORIGIN');
  }
  if (config.AUTH_MODE === 'demo') {
    const loopback = ['127.0.0.1', 'localhost', '[::1]'];
    if (
      config.NODE_ENV === 'production' ||
      !loopback.includes(origin.hostname) ||
      !['127.0.0.1', 'localhost', '::1'].includes(config.API_HOST)
    ) {
      throw new Error(
        'Modo demo permitido somente em ambiente local não produtivo.',
      );
    }
    // Chave efêmera exclusivamente local; não exige Google ou segredo de exemplo.
    if (!config.AUTH_SECRET)
      config.AUTH_SECRET = randomBytes(32).toString('base64');
  }
  if (
    config.LOCAL_SETUP_ENABLED === 'true' &&
    (config.AUTH_MODE !== 'local' ||
      config.NODE_ENV === 'production' ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
      !['127.0.0.1', 'localhost', '::1'].includes(config.API_HOST))
  )
    throw new Error(
      'Configuração inicial permitida somente no modo local fora de produção.',
    );
  if (
    config.AUTH_MODE === 'local' &&
    (!/^[A-Za-z0-9+/]{43}=$/.test(config.AUTH_SECRET) ||
      Buffer.from(config.AUTH_SECRET, 'base64').length !== 32)
  )
    throw new Error('Configuração inválida: AUTH_SECRET');
  const googleConfigured =
    config.AUTH_MODE === 'google' &&
    Boolean(
      config.GOOGLE_CLIENT_ID ||
      config.GOOGLE_CLIENT_SECRET ||
      config.AUTH_SECRET,
    );
  if (
    (googleConfigured &&
      (!config.GOOGLE_CLIENT_ID || !config.GOOGLE_CLIENT_SECRET)) ||
    ((googleConfigured || config.AUTH_MODE === 'demo') &&
      (!/^[A-Za-z0-9+/]{43}=$/.test(config.AUTH_SECRET) ||
        Buffer.from(config.AUTH_SECRET, 'base64').length !== 32))
  ) {
    throw new Error(
      'Configuração inválida: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_SECRET',
    );
  }
  if (config.GARMIN_PROVIDER === 'personal') {
    if (
      config.AUTH_MODE !== 'local' ||
      config.NODE_ENV === 'production' ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
      !['127.0.0.1', 'localhost', '::1'].includes(config.API_HOST)
    )
      throw new Error(
        'Garmin Personal exige modo local, bind e origem loopback fora de produção.',
      );
    if (!z.uuid().safeParse(config.GARMIN_PERSONAL_OWNER_COACH_ID).success)
      throw new Error('Configuração inválida: GARMIN_PERSONAL_OWNER_COACH_ID');
    if (
      config.GARMIN_PERSONAL_API_KEY &&
      !/^[\x21-\x7E]{16,4096}$/.test(config.GARMIN_PERSONAL_API_KEY)
    )
      throw new Error('Configuração inválida: GARMIN_PERSONAL_API_KEY');
    if (
      !/^[A-Za-z0-9+/]{43}=$/.test(config.GARMIN_TOKEN_KEY) ||
      Buffer.from(config.GARMIN_TOKEN_KEY, 'base64').length !== 32
    )
      throw new Error('Configuração inválida: GARMIN_TOKEN_KEY');
  }
  if (config.GARMIN_PROVIDER === 'mock') {
    if (config.AUTH_MODE !== 'demo' || config.NODE_ENV === 'production')
      throw new Error('Garmin mock exige modo demo local fora de produção.');
    for (const key of [
      'GARMIN_TOKEN_KEY',
      'GARMIN_MOCK_SIGNING_KEY',
    ] as const) {
      if (
        !/^[A-Za-z0-9+/]{43}=$/.test(config[key]) ||
        Buffer.from(config[key], 'base64').length !== 32
      )
        throw new Error(`Configuração inválida: ${key}`);
    }
  }
  if (config.EMAIL_PROVIDER === 'lucx-relay') {
    let relay: URL;
    try {
      relay = new URL(config.EMAIL_RELAY_URL);
    } catch {
      throw new Error('Configuração inválida: EMAIL_RELAY_URL');
    }
    if (
      relay.protocol !== 'https:' ||
      relay.username ||
      relay.password ||
      relay.search ||
      relay.hash ||
      relay.pathname !== '/api/email/balducore'
    )
      throw new Error('Configuração inválida: EMAIL_RELAY_URL');
    if (!/^[\x21-\x7E]{32,512}$/.test(config.EMAIL_RELAY_SECRET))
      throw new Error('Configuração inválida: EMAIL_RELAY_SECRET');
  }
  return config;
}
