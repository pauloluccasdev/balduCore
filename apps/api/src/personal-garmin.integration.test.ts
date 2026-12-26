import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { JobWithMetadata } from 'pg-boss';
import { createTestApp } from './test-support/test-app.js';
import { GarminPersonalProvider } from './modules/garmin-connections/personal-provider.js';
import { PERSONAL_CONFIRMATION_VERSION } from './modules/garmin-connections/personal-confirmation.js';
import {
  hashPassword,
  LOCAL_ISSUER,
} from './modules/auth/local-credentials.js';
import type { IntegrationJob } from './modules/activity-processing/queue.js';
const password = 'Frase sintética para testes isolados!';
const baseConfirmation = {
  confirmOwnData: true,
  version: PERSONAL_CONFIRMATION_VERSION,
};
const token = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`;
async function cleanup(
  server: Awaited<ReturnType<typeof createTestApp>>,
  ids: string[],
) {
  const db = server.database.client;
  const where = { coachId: { in: ids } };
  try {
    await db.monitoringEvent.deleteMany({ where });
    await db.sportsAnalysis.deleteMany({ where });
    await db.activitySample.deleteMany({ where });
    await db.activitySplit.deleteMany({ where });
    await db.activity.deleteMany({ where });
    await db.integrationEvent.deleteMany({ where });
    await db.garminConnection.deleteMany({ where });
    await db.personalDataAccess.deleteMany({ where });
    await db.coachAthleteRelationship.deleteMany({ where });
    await db.athlete.deleteMany({ where });
    await db.auditLog.deleteMany({ where });
    await db.coach.deleteMany({ where: { id: { in: ids } } });
  } finally {
    await server.close();
  }
}
async function student(
  server: Awaited<ReturnType<typeof createTestApp>>,
  coachId: string,
) {
  const athlete = await server.database.client.athlete.create({
    data: {
      coachId,
      name: 'Paulo ALUNO TESTE',
      email: `student-${randomUUID()}@example.test`,
    },
  });
  await server.database.client.coachAthleteRelationship.create({
    data: { coachId, athleteId: athlete.id, status: 'pending' },
  });
  return athlete;
}
async function coach(
  server: Awaited<ReturnType<typeof createTestApp>>,
  id: string,
) {
  return server.database.client.coach.create({
    data: {
      id,
      issuer: LOCAL_ISSUER,
      subject: randomUUID(),
      name: 'Titular de teste isolado',
      email: `personal-${id}@example.test`,
      localCredential: {
        create: {
          email: `personal-${id}@example.test`,
          passwordHash: await hashPassword(password),
        },
      },
    },
  });
}
const job = (id: string): JobWithMetadata<IntegrationJob> =>
  ({
    data: { eventId: id },
    startedOn: new Date(),
    expireInSeconds: 30,
  }) as JobWithMetadata<IntegrationJob>;
test('Personal: sessão/CSRF, titular único, autorização própria, publicação/fila, replay, atualização, Retry-After e reconexão concorrente', async () => {
  const startedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const ownerId = randomUUID(),
    otherId = randomUUID();
  let distance = 10000,
    upstream = 200,
    lists = 0;
  let validationGate: Promise<void> | undefined;
  let onValidation: (() => void) | undefined;
  const provider = new GarminPersonalProvider(async (input) => {
    const url = String(input);
    if (url.includes('/token')) return new Response(token);
    if (url.endsWith('/settings')) {
      onValidation?.();
      await validationGate;
      return Response.json({ displayName: 'Isolated' });
    }
    lists++;
    if (upstream !== 200)
      return new Response('sensitive-provider-body', {
        status: upstream,
        headers: { 'Retry-After': '120' },
      });
    return Response.json([
      {
        activityId: 123,
        ownerId: 456,
        startTimeGMT: startedAt,
        activityType: { typeKey: 'running' },
        distance,
        duration: 3600,
        averageHR: 145,
      },
    ]);
  });
  const server = await createTestApp(0, undefined, 'local', false, false, {
    ownerCoachId: ownerId,
    key: 'synthetic-key-isolated-integration',
    provider,
  });
  const db = server.database.client;
  const personal = server.garmin.service.personal!;
  const post = (path: string, body: unknown, cookie = '', csrf = '') =>
    fetch(`${server.base}${path}`, {
      method: 'POST',
      headers: {
        origin: server.config.APP_ORIGIN,
        'content-type': 'application/json',
        cookie,
        'x-csrf-token': csrf,
      },
      body: JSON.stringify(body),
    });
  try {
    const owner = await coach(server, ownerId);
    await coach(server, otherId);
    const target = await student(server, ownerId);
    const confirmation = { ...baseConfirmation, athleteId: target.id };
    assert.equal((await fetch(`${server.base}/garmin/personal`)).status, 401);
    const signed = await post('/auth/local/login', {
      email: owner.email,
      password,
    });
    assert.equal(signed.status, 200);
    const cookie = signed.headers.get('set-cookie')!.split(';')[0];
    const principal = await (
      await fetch(`${server.base}/auth/session`, { headers: { cookie } })
    ).json();
    assert.equal(
      (await post('/garmin/personal/connect', confirmation, cookie)).status,
      403,
    );
    assert.equal(
      (
        await post(
          '/garmin/personal/connect',
          { confirmOwnData: false },
          cookie,
          principal.csrf,
        )
      ).status,
      400,
    );
    await assert.rejects(personal.connect(otherId, confirmation), (error) =>
      Boolean(
        error &&
        typeof error === 'object' &&
        'status' in error &&
        error.status === 404,
      ),
    );
    assert.deepEqual(await personal.status(otherId), { allowed: false });
    const connected = await Promise.all([
      personal.connect(ownerId, confirmation),
      personal.connect(ownerId, confirmation),
    ]);
    assert.ok(connected.every((c) => c.allowed));
    assert.equal(await db.athlete.count({ where: { coachId: ownerId } }), 1);
    assert.equal(
      await db.consentEvidence.count({ where: { coachId: ownerId } }),
      0,
    );
    assert.equal(
      await db.enrollmentSession.count({ where: { coachId: ownerId } }),
      0,
    );
    const connection = await db.garminConnection.findFirstOrThrow({
      where: { coachId: ownerId },
    });
    const overview = await server.garmin.service.overview(ownerId);
    assert.equal(overview.officialAvailable, true);
    assert.equal(overview.businessAvailable, false);
    assert.equal(overview.isSynthetic, false);
    assert.equal(connection.athleteId, target.id);
    const profile = await db.athlete.findUniqueOrThrow({
      where: { id: target.id },
    });
    assert.notEqual(profile.email, owner.email);
    const forbidden = await student(server, otherId);
    await assert.rejects(
      personal.connect(ownerId, { ...confirmation, athleteId: forbidden.id }),
      (error) =>
        Boolean(
          error &&
          typeof error === 'object' &&
          'status' in error &&
          error.status === 404,
        ),
    );
    assert.equal(connection.generation, 1);
    assert.equal(connection.isSynthetic, false);
    assert.equal(connection.encryptedCredentials!.includes(token), false);
    const syncs = await Promise.all([
      personal.sync(ownerId),
      personal.sync(ownerId),
    ]);
    assert.equal(syncs[0].eventId, syncs[1].eventId);
    await Promise.all([
      server.garmin.worker!.process(job(syncs[0].eventId)),
      server.garmin.worker!.process(job(syncs[0].eventId)),
    ]);
    assert.equal(lists, 1);
    let activity = await db.activity.findFirstOrThrow({
      where: { coachId: ownerId },
    });
    assert.equal(activity.source, 'garmin_personal');
    assert.equal(activity.isSynthetic, false);
    assert.equal(activity.revision, 1);
    assert.equal(activity.distanceMeters, 10000);
    assert.equal(
      (
        await fetch(`${server.base}/activities/${activity.id}`, {
          headers: { cookie },
        })
      ).status,
      200,
    );
    const dash = await fetch(`${server.base}/dashboard`, {
      headers: { cookie },
    });
    assert.equal(dash.status, 200);
    assert.equal(JSON.stringify(await dash.json()).includes(activity.id), true);
    const other = await post('/auth/local/login', {
      email: `personal-${otherId}@example.test`,
      password,
    });
    const otherCookie = other.headers.get('set-cookie')!.split(';')[0];
    assert.equal(
      (
        await fetch(`${server.base}/activities/${activity.id}`, {
          headers: { cookie: otherCookie },
        })
      ).status,
      404,
    );
    await server.garmin.worker!.process(job(syncs[0].eventId));
    assert.equal(lists, 1);
    assert.equal(await db.activity.count({ where: { coachId: ownerId } }), 1);
    await assert.rejects(personal.sync(ownerId));
    // Nova consulta com conteúdo idêntico preserva revisão e número de atividades.
    await db.personalDataAccess.update({
      where: { coachId: ownerId },
      data: { nextRequestAt: null },
    });
    const same = await personal.sync(ownerId);
    await server.garmin.worker!.process(job(same.eventId));
    assert.equal(
      (await db.activity.findUniqueOrThrow({ where: { id: activity.id } }))
        .revision,
      1,
    );

    await db.personalDataAccess.update({
      where: { coachId: ownerId },
      data: { nextRequestAt: null },
    });
    distance = 11000;
    const updated = await personal.sync(ownerId);
    await server.garmin.worker!.process(job(updated.eventId));
    activity = await db.activity.findUniqueOrThrow({
      where: { id: activity.id },
    });
    assert.equal(activity.revision, 2);
    assert.equal(activity.distanceMeters, 11000);
    assert.equal(await db.activity.count({ where: { coachId: ownerId } }), 1);
    await db.personalDataAccess.update({
      where: { coachId: ownerId },
      data: { nextRequestAt: null },
    });
    upstream = 429;
    const limited = await personal.sync(ownerId);
    await server.garmin.worker!.process(job(limited.eventId));
    let event = await db.integrationEvent.findUniqueOrThrow({
      where: { id: limited.eventId },
    });
    assert.equal(event.status, 'retry');
    assert.equal(event.errorCode, 'personal_rate_limited');
    assert.ok(event.jobId);
    const access = await db.personalDataAccess.findUniqueOrThrow({
      where: { coachId: ownerId },
    });
    assert.ok(access.nextRequestAt!.getTime() > Date.now() + 115000);
    const callsBefore = lists;
    await server.garmin.worker!.process(job(limited.eventId));
    assert.equal(lists, callsBefore);
    await db.personalDataAccess.update({
      where: { coachId: ownerId },
      data: { nextRequestAt: new Date(0) },
    });
    upstream = 401;
    await server.garmin.worker!.process(job(limited.eventId));
    event = await db.integrationEvent.findUniqueOrThrow({
      where: { id: limited.eventId },
    });
    assert.equal(event.status, 'failed');
    assert.equal(
      (
        await db.garminConnection.findUniqueOrThrow({
          where: { id: connection.id },
        })
      ).status,
      'error',
    );
    // O retorno de uma reconexão em andamento não pode reabrir um acesso retirado.
    let release!: () => void;
    let entered!: () => void;
    validationGate = new Promise((resolve) => (release = resolve));
    const reached = new Promise<void>((resolve) => (entered = resolve));
    onValidation = entered;
    const reconnect = personal.connect(ownerId, confirmation);
    await reached;
    await personal.disconnect(ownerId);
    release();
    await assert.rejects(reconnect);
    assert.equal(
      (
        await db.garminConnection.findUniqueOrThrow({
          where: { id: connection.id },
        })
      ).encryptedCredentials,
      null,
    );
    assert.equal(
      (
        await fetch(`${server.base}/activities/${activity.id}`, {
          headers: { cookie },
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await (
          await fetch(`${server.base}/activities`, { headers: { cookie } })
        ).json()
      ).total,
      0,
    );
    const another = await student(server, ownerId);
    await assert.rejects(
      personal.connect(ownerId, { ...confirmation, athleteId: another.id }),
      (error) =>
        Boolean(
          error &&
          typeof error === 'object' &&
          'status' in error &&
          error.status === 409,
        ),
    );
    assert.equal(
      JSON.stringify(await personal.status(ownerId)).includes(token),
      false,
    );
  } finally {
    await cleanup(server, [ownerId, otherId]);
  }
});
test('Personal: desconexão durante leitura remota impede publicação tardia e não cria revogação mock', async () => {
  const ownerId = randomUUID();
  let release!: () => void;
  let entered!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const reached = new Promise<void>((resolve) => (entered = resolve));
  const provider = new GarminPersonalProvider(async (input) => {
    const url = String(input);
    if (url.includes('/token')) return new Response(token);
    if (url.endsWith('/settings'))
      return Response.json({ displayName: 'Isolated' });
    entered();
    await gate;
    return Response.json([
      {
        activityId: 987,
        ownerId: 456,
        startTimeGMT: '2026-12-20 11:30:00',
        distance: 1000,
        duration: 300,
      },
    ]);
  });
  const server = await createTestApp(0, undefined, 'local', false, false, {
    ownerCoachId: ownerId,
    key: 'synthetic-key-isolated-cancellation',
    provider,
  });
  let running: Promise<void> | undefined;
  try {
    await coach(server, ownerId);
    const target = await student(server, ownerId);
    const confirmation = { ...baseConfirmation, athleteId: target.id };
    const personal = server.garmin.service.personal!;
    await personal.connect(ownerId, confirmation);
    const request = await personal.sync(ownerId);
    const run = server.garmin.worker!.process(job(request.eventId));
    running = run;
    await reached;
    // Lease expirado invalida o processo antigo e recupera a intenção mesmo sem job útil.
    await server.database.client.integrationEvent.update({
      where: { id: request.eventId },
      data: { leaseUntil: new Date(0) },
    });
    await server.garmin.worker!.recoverIntents();
    const recovered =
      await server.database.client.integrationEvent.findUniqueOrThrow({
        where: { id: request.eventId },
      });
    assert.equal(recovered.status, 'queued');
    assert.equal(recovered.runToken, null);
    assert.ok(recovered.jobId);
    await personal.disconnect(ownerId);
    release();
    await run;
    assert.equal(
      await server.database.client.activity.count({
        where: { coachId: ownerId },
      }),
      0,
    );
    assert.equal(
      (
        await server.database.client.integrationEvent.findUniqueOrThrow({
          where: { id: request.eventId },
        })
      ).status,
      'cancelled',
    );
    assert.equal(
      await server.database.client.integrationEvent.count({
        where: { coachId: ownerId, kind: 'revoke' },
      }),
      0,
    );
    await assert.rejects(personal.sync(ownerId));
  } finally {
    release?.();
    await running?.catch(() => {});
    await cleanup(server, [ownerId]);
  }
});
