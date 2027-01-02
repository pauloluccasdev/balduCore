import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestApp } from './test-support/test-app.js';
import { AuthService } from './modules/auth/auth.service.js';
import type { Request } from 'express';
test('demo local: contas fixas, origem, sessão real, origem sintética e separação do Google', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  const { base, config, database } = app;
  const login = async (account: string, origin = config.APP_ORIGIN) =>
    fetch(`${base}/auth/demo`, {
      method: 'POST',
      redirect: 'manual',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ account }),
    });
  try {
    assert.deepEqual(await (await fetch(`${base}/auth/status`)).json(), {
      mode: 'demo',
      configured: true,
    });
    assert.equal((await login('1', 'https://other.example')).status, 403);
    assert.equal((await login('arbitrary-coach')).status, 400);
    const signed = await login('1');
    assert.equal(signed.status, 200);
    const cookie = signed.headers.getSetCookie()[0].split(';')[0];
    const session = await (
      await fetch(`${base}/auth/session`, { headers: { cookie } })
    ).json();
    assert.equal(session.isSynthetic, true);
    assert.equal(session.coach.name, 'Treinador Demo 1');
    const saved = await fetch(`${base}/athletes`, {
      method: 'POST',
      headers: {
        cookie,
        origin: config.APP_ORIGIN,
        'content-type': 'application/json',
        'x-csrf-token': session.csrf,
      },
      body: JSON.stringify({
        name: 'Aluno fictício API',
        email: `demo-${Date.now()}@example.test`,
      }),
    });
    assert.equal(saved.status, 201);
    const athlete = await saved.json();
    assert.equal(athlete.isSynthetic, true);
    const second = await login('2');
    const secondCookie = second.headers.getSetCookie()[0].split(';')[0];
    assert.equal(
      (
        await fetch(`${base}/athletes/${athlete.id}`, {
          headers: { cookie: secondCookie },
        })
      ).status,
      404,
    );
    const google = new AuthService(
      database.client,
      { ...config, AUTH_MODE: 'google' },
      {
        start: async () => '',
        finish: async () => {
          throw new Error('not used');
        },
      },
    );
    await assert.rejects(
      google.authenticate({ headers: { cookie } } as Request),
      (error) =>
        Boolean(
          error &&
          typeof error === 'object' &&
          'status' in error &&
          error.status === 401,
        ),
    );
    assert.equal(
      (await fetch(`${base}/auth/google`, { redirect: 'manual' })).status,
      503,
    );
    const realMode = await createTestApp();
    try {
      assert.equal(
        (await fetch(`${realMode.base}/auth/demo`, { method: 'POST' })).status,
        404,
      );
    } finally {
      await realMode.close();
    }
  } finally {
    await app.close();
  }
});

test('biblioteca privada sem Garmin: validação, concorrência e isolamento', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const path = app.base + '/workout-templates';
    async function coach(account: string) {
      const login = await fetch(app.base + '/auth/demo', {
        method: 'POST',
        headers: {
          origin: app.config.APP_ORIGIN,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ account }),
      });
      const cookie = login.headers.getSetCookie()[0].split(';')[0];
      const { csrf } = await (
        await fetch(app.base + '/auth/session', { headers: { cookie } })
      ).json();
      return (method: string, suffix: string, body?: unknown) =>
        fetch(path + suffix, {
          method,
          headers: {
            cookie,
            origin: app.config.APP_ORIGIN,
            'content-type': 'application/json',
            'x-csrf-token': csrf,
          },
          body: JSON.stringify(body),
        });
    }
    const first = await coach('1'),
      other = await coach('2');
    const plan = {
      name: 'Corrida ' + crypto.randomUUID(),
      sport: 'RUNNING',
      steps: [{ intensity: 'ACTIVE', minutes: 25 }],
    };
    assert.equal((await fetch(path)).status, 401);
    assert.equal(
      (await first('POST', '', { ...plan, athleteId: '123' })).status,
      400,
    );
    assert.equal((await first('POST', '', { ...plan, steps: [] })).status, 400);
    const created = await first('POST', '', plan);
    assert.equal(created.status, 201);
    const { id } = await created.json();
    const query = '?q=' + encodeURIComponent(plan.name);
    assert.equal((await (await other('GET', query)).json()).total, 0);
    const own = await (await first('GET', query + '&sport=RUNNING')).json();
    assert.equal(own.items[0].id, id);
    assert.deepEqual(own.items[0].details.steps, plan.steps);
    assert.equal(
      (await first('POST', '', { ...plan, name: plan.name.toUpperCase() }))
        .status,
      409,
    );
    const url = '/' + id + '?version=1';
    assert.equal((await other('PUT', url, plan)).status, 409);
    assert.equal((await other('DELETE', url)).status, 409);
    const edits = await Promise.all([
      first('PUT', url, plan),
      first('PUT', url, plan),
    ]);
    assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await first('DELETE', url)).status, 409);
    assert.equal((await first('DELETE', '/' + id + '?version=2')).status, 204);
    assert.equal((await (await first('GET', query)).json()).total, 0);
    assert.equal(
      await app.database.client.auditLog.count({ where: { resourceId: id } }),
      3,
    );
  } finally {
    await app.close();
  }
});

test('grupos privados só aceitam alunos ativos do treinador e preservam os cadastros', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const { enrolledAthlete } =
      await import('./test-support/enrolled-athlete.js');
    const { coach, other, athlete, post, get } = await enrolledAthlete(app);
    const name = 'Grupo ' + crypto.randomUUID();
    const body = { name, athleteIds: [athlete.id] };
    const path = '/training-groups';
    assert.equal(
      (await post(path, body, other.cookie, other.csrf)).status,
      400,
    );
    assert.equal((await post(path, body, coach.cookie, '')).status, 403);
    const created = await post(path, body, coach.cookie, coach.csrf);
    assert.equal(created.status, 201);
    const { id } = await created.json();
    const list = async (cookie: string) =>
      (
        (await (await get(path, cookie)).json()) as {
          id: string;
          members: { athleteId: string }[];
        }[]
      ).find((g) => g.id === id);
    assert.deepEqual((await list(coach.cookie))?.members, [
      { athleteId: athlete.id },
    ]);
    assert.equal(await list(other.cookie), undefined);
    const change = (user: typeof coach, method: string, version: number) =>
      fetch(app.base + path + '/' + id + '?version=' + version, {
        method,
        headers: {
          cookie: user.cookie,
          origin: app.config.APP_ORIGIN,
          'x-csrf-token': user.csrf,
          'content-type': 'application/json',
        },
        body:
          method === 'PUT'
            ? JSON.stringify({ ...body, name: name + ' 2' })
            : undefined,
      });
    assert.equal((await change(other, 'DELETE', 1)).status, 409);
    assert.equal((await change(coach, 'PUT', 1)).status, 200);
    assert.equal((await change(coach, 'DELETE', 1)).status, 409);
    await app.database.client.coachAthleteRelationship.update({
      where: { athleteId: athlete.id },
      data: { status: 'ended', endedAt: new Date() },
    });
    assert.deepEqual((await list(coach.cookie))?.members, []);
    assert.equal((await change(coach, 'PUT', 2)).status, 400);
    assert.equal((await change(coach, 'DELETE', 2)).status, 204);
    assert.ok(
      await app.database.client.athlete.findUnique({
        where: { id: athlete.id },
      }),
    );
  } finally {
    await app.close();
  }
});
