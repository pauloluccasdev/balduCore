import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LucxEmailRelay,
  EmailDeliveryError,
} from './modules/email/lucx-relay.js';
import { readConfig } from './config.js';
const config = {
  EMAIL_PROVIDER: 'lucx-relay' as const,
  EMAIL_RELAY_URL: 'https://lucxtech.example.test/api/email/balducore',
  EMAIL_RELAY_SECRET: 'a'.repeat(43),
};
const message = {
  to: 'student@example.test',
  subject: 'Convite',
  text: 'Material de teste',
};
test('email configuration is disabled by default and rejects invalid relay URLs/secrets', () => {
  const base = {
    DATABASE_URL: 'postgresql://user:password@localhost/db',
    AUTH_MODE: 'demo',
  };
  assert.equal(readConfig(base).EMAIL_PROVIDER, 'disabled');
  for (const url of [
    'http://lucxtech.example.test/api/email/balducore',
    'https://lucxtech.example.test/api/email/liora',
    'https://name:password@lucxtech.example.test/api/email/balducore',
    'https://lucxtech.example.test/api/email/balducore?secret=x',
  ])
    assert.throws(
      () => readConfig({ ...base, ...config, EMAIL_RELAY_URL: url }),
      /EMAIL_RELAY_URL/,
    );
  assert.throws(
    () => readConfig({ ...base, ...config, EMAIL_RELAY_SECRET: 'short' }),
    /EMAIL_RELAY_SECRET/,
  );
  assert.equal(readConfig({ ...base, ...config }).EMAIL_PROVIDER, 'lucx-relay');
});
test('disabled or invalid message makes no outbound call', async () => {
  let calls = 0;
  const request: typeof fetch = async () => {
    calls++;
    return Response.json({ ok: true });
  };
  await assert.rejects(
    new LucxEmailRelay({ ...config, EMAIL_PROVIDER: 'disabled' }, request).send(
      message,
    ),
    new EmailDeliveryError('EMAIL_DISABLED'),
  );
  await assert.rejects(
    new LucxEmailRelay(config, request).send({ ...message, to: 'invalid' }),
    new EmailDeliveryError('EMAIL_INVALID_MESSAGE'),
  );
  assert.equal(calls, 0);
});
test('sends one recipient and secret only in server header, without redirects', async () => {
  let calls = 0;
  const request: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(url, config.EMAIL_RELAY_URL);
    assert.equal(init?.redirect, 'manual');
    assert.equal(
      (init?.headers as Record<string, string>).Authorization,
      `Bearer ${config.EMAIL_RELAY_SECRET}`,
    );
    assert.ok(init?.signal);
    assert.deepEqual(JSON.parse(init?.body as string), {
      to: [message.to],
      subject: message.subject,
      text: message.text,
    });
    return Response.json({ ok: true });
  };
  assert.deepEqual(await new LucxEmailRelay(config, request).send(message), {
    status: 'accepted',
  });
  assert.equal(calls, 1);
});
test('rejects explicit client refusal without echoing provider body', async () => {
  const request: typeof fetch = async () =>
    new Response('private provider body', { status: 401 });
  await assert.rejects(
    new LucxEmailRelay(config, request).send(message),
    new EmailDeliveryError('EMAIL_REJECTED'),
  );
});
test('network, redirect, 5xx and malformed acknowledgement remain uncertain with no retry', async () => {
  const responses = [
    () => {
      throw new Error('private request details');
    },
    () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://other.example.test' },
      }),
    () => new Response('provider secret', { status: 502 }),
    () => Response.json({ ok: false }),
    () =>
      new Response('x'.repeat(4097), {
        headers: { 'content-type': 'application/json' },
      }),
    () =>
      new Response('invalid', {
        headers: { 'content-type': 'application/json' },
      }),
  ];
  for (const response of responses) {
    let calls = 0;
    const request: typeof fetch = async () => {
      calls++;
      return response();
    };
    await assert.rejects(
      new LucxEmailRelay(config, request).send(message),
      new EmailDeliveryError('EMAIL_RESULT_UNKNOWN'),
    );
    assert.equal(calls, 1);
  }
});
