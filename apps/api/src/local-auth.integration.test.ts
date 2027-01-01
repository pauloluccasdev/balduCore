import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp } from './test-support/test-app.js';
import {
  hashPassword,
  LOCAL_ISSUER,
} from './modules/auth/local-credentials.js';
import { digest } from './modules/auth/security.js';
import { randomUUID } from 'node:crypto';
test('login local: primeiro cadastro concorrente, senha, sessão, CSRF, isolamento e modos legados bloqueados', async () => {
  const server = await createTestApp(0, undefined, 'local');
  const { base, config, database } = server;
  const suffix = randomUUID();
  const email = `local-${suffix}@example.test`;
  const password = 'Uma frase de teste suficientemente longa!';
  const post = (
    path: string,
    body: unknown,
    extra: Record<string, string> = {},
  ) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: {
        origin: config.APP_ORIGIN,
        'content-type': 'application/json',
        ...extra,
      },
      body: JSON.stringify(body),
    });
  const session = async (cookie: string) =>
    fetch(`${base}/auth/session`, { headers: { cookie } });
  const owned: string[] = [];
  try {
    assert.equal(
      await database.client.localCredential.count(),
      0,
      'O banco de teste deve estar sem credenciais locais antes deste teste.',
    );
    assert.equal(
      (await (await fetch(`${base}/auth/status`)).json()).setupAvailable,
      true,
    );
    assert.equal(
      (await post('/auth/local/setup', {}, { origin: 'https://other.example' }))
        .status,
      403,
    );
    assert.equal(
      (
        await post('/auth/local/setup', {
          name: 'Coach',
          email,
          password: 'short',
        })
      ).status,
      400,
    );
    const race = await Promise.all([
      post('/auth/local/setup', {
        name: 'Coach local',
        email: email.toUpperCase(),
        password,
      }),
      post('/auth/local/setup', { name: 'Coach concorrente', email, password }),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
    const credential = await database.client.localCredential.findUniqueOrThrow({
      where: { email },
      include: { coach: true },
    });
    owned.push(credential.coachId);
    assert.equal(credential.coach.issuer, LOCAL_ISSUER);
    assert.notEqual(credential.passwordHash, password);
    assert.equal(
      (await (await fetch(`${base}/auth/status`)).json()).setupAvailable,
      false,
    );
    assert.equal(
      (
        await post('/auth/local/setup', {
          name: 'Outro',
          email: `other-${email}`,
          password,
        })
      ).status,
      409,
    );
    const wrong = await post('/auth/local/login', {
      email,
      password: password + 'x',
    });
    const unknown = await post('/auth/local/login', {
      email: `absent-${email}`,
      password,
    });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(await wrong.json(), await unknown.json());
    const signed = await post('/auth/local/login', {
      email: email.toUpperCase(),
      password,
    });
    assert.equal(signed.status, 200);
    const header = signed.headers.get('set-cookie')!;
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    const cookie = header.split(';')[0];
    const data = await (await session(cookie)).json();
    assert.equal(data.isSynthetic, false);
    assert.equal(data.mode, 'local');
    assert.equal(data.coach.id, credential.coachId);
    assert.equal(JSON.stringify(data).includes('passwordHash'), false);
    const athleteBody = { name: 'Atleta local', email: `athlete-${email}` };
    assert.equal(
      (await post('/athletes', athleteBody, { cookie })).status,
      403,
    );
    const created = await post('/athletes', athleteBody, {
      cookie,
      'x-csrf-token': data.csrf,
    });
    assert.equal(created.status, 201);
    const athlete = await created.json();
    const second = await database.client.coach.create({
      data: {
        issuer: LOCAL_ISSUER,
        subject: randomUUID(),
        name: 'Outro coach',
        email: `second-${email}`,
        localCredential: {
          create: {
            email: `second-${email}`,
            passwordHash: await hashPassword(password),
          },
        },
      },
    });
    owned.push(second.id);
    // Um outro origin de teste também verifica limites independentes por ambiente.
    const other = await createTestApp(0, undefined, 'local');
    try {
      const result = await fetch(`${other.base}/auth/local/login`, {
        method: 'POST',
        headers: {
          origin: other.config.APP_ORIGIN,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ email: second.email, password }),
      });
      assert.equal(result.status, 200);
      const otherCookie = result.headers.get('set-cookie')!.split(';')[0];
      assert.equal(
        (
          await fetch(`${other.base}/athletes/${athlete.id}`, {
            headers: { cookie: otherCookie },
          })
        ).status,
        404,
      );
    } finally {
      await other.close();
    }
    const renewed = await post(
      '/auth/local/login',
      { email, password },
      { cookie },
    );
    assert.equal(renewed.status, 200);
    assert.equal((await session(cookie)).status, 401);
    const newCookie = renewed.headers.get('set-cookie')!.split(';')[0];
    await database.client.coach.update({
      where: { id: credential.coachId },
      data: { enabled: false },
    });
    assert.equal((await session(newCookie)).status, 401);
    assert.equal(
      (await post('/auth/local/login', { email, password })).status,
      401,
    );
    await database.client.coach.update({
      where: { id: credential.coachId },
      data: { enabled: true },
    });
    const principal = await (await session(newCookie)).json();
    assert.equal(
      (
        await post(
          '/auth/logout',
          {},
          {
            cookie: newCookie,
            'x-csrf-token': principal.csrf,
            origin: 'https://other.example',
          },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await post(
          '/auth/logout',
          {},
          { cookie: newCookie, 'x-csrf-token': principal.csrf },
        )
      ).status,
      204,
    );
    assert.equal((await session(newCookie)).status, 401);
    assert.equal((await post('/auth/demo', { account: '1' })).status, 404);
    assert.equal(
      (await fetch(`${base}/auth/google`, { redirect: 'manual' })).status,
      503,
    );
    // Expiração da sessão é verificada independentemente da assinatura/cookie.
    const expired = await post('/auth/local/login', { email, password });
    assert.equal(expired.status, 200);
    const expiredCookie = expired.headers.get('set-cookie')!.split(';')[0];
    await database.client.coachSession.update({
      where: { tokenHash: digest(expiredCookie.split('=')[1]) },
      data: { expiresAt: new Date(0) },
    });
    assert.equal((await session(expiredCookie)).status, 401);
    assert.equal(
      (await post('/auth/local/login', { email, password })).status,
      429,
    );
  } finally {
    const ids = [
      ...new Set([
        ...owned,
        ...(
          await database.client.coach.findMany({
            where: {
              issuer: LOCAL_ISSUER,
              email: { in: [email, `second-${email}`] },
            },
          })
        ).map((c) => c.id),
      ]),
    ];
    await database.client.auditLog.deleteMany({
      where: { coachId: { in: ids } },
    });
    await database.client.coachAthleteRelationship.deleteMany({
      where: { coachId: { in: ids } },
    });
    await database.client.athlete.deleteMany({
      where: { coachId: { in: ids } },
    });
    await database.client.coach.deleteMany({ where: { id: { in: ids } } });
    await server.close();
  }
});
