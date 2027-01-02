import { askAthlete } from './modules/sports-analysis/athlete-assistant.js';
import { AnalysisService } from './modules/sports-analysis/analysis.service.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { JobWithMetadata } from 'pg-boss';
import { createTestApp } from './test-support/test-app.js';
import {
  enrolledAthlete,
  cookieOf,
  type TestApp,
} from './test-support/enrolled-athlete.js';
import {
  analysisInput,
  analysisSample,
  analysisSplit,
} from './test-support/analysis-fixture.js';
import { ALGORITHM_VERSION } from './modules/sports-analysis/calculations.js';
import { enqueueAnalysis } from './modules/sports-analysis/processing.js';
import { digest } from './modules/auth/security.js';
import type { IntegrationJob } from './modules/activity-processing/queue.js';
async function persist(
  app: TestApp,
  flow: Awaited<ReturnType<typeof enrolledAthlete>>,
) {
  const fixture = analysisInput({
    samples: Array.from({ length: 61 }, (_, index) =>
      analysisSample(index, {
        heartRateBpm: 140 + (index % 20),
        cadenceRpm: 80,
        altitudeMeters: 100 + (index % 10),
      }),
    ),
    splits: [
      analysisSplit(0),
      analysisSplit(1, {
        timerSeconds: 230,
        avgHeartRateBpm: 150,
        avgCadenceRpm: 88,
      }),
    ],
  });
  const { samples, splits, ...summary } = fixture;
  return app.database.client.$transaction(async (tx) => {
    const activity = await tx.activity.create({
      data: {
        ...summary,
        id: randomUUID(),
        coachId: flow.coach.id,
        athleteId: flow.athlete.id,
        externalId: randomUUID(),
        dataHash: digest(randomUUID()),
      },
    });
    const scope = {
      coachId: flow.coach.id,
      athleteId: flow.athlete.id,
      activityId: activity.id,
    };
    await tx.activitySample.createMany({
      data: samples.map((sample) => ({ ...sample, ...scope })),
    });
    await tx.activitySplit.createMany({
      data: splits.map((split) => ({ ...split, ...scope })),
    });
    return activity;
  });
}
async function runNext(app: TestApp) {
  const queue = app.garmin.service.queue!;
  const [job] = await queue.boss.fetch<IntegrationJob>(queue.name, {
    includeMetadata: true,
  });
  assert.ok(job);
  await app.garmin.worker!.process(job);
  await queue.boss.complete(queue.name, {
    id: job.id,
    retryCount: job.retryCount,
  });
  return job;
}
const jobFor = (id: string, expired = false) =>
  ({
    data: { eventId: id, kind: 'analysis' },
    startedOn: expired ? new Date(0) : new Date(),
    expireInSeconds: 30,
  }) as JobWithMetadata<IntegrationJob>;
test('análise: GET sem mutação, autorização/CSRF, snapshot idempotente, séries e comparação com revisão', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app),
      activity = await persist(app, flow),
      path = `/activities/${activity.id}/analysis`,
      db = app.database.client;
    assert.equal((await flow.get(path)).status, 401);
    assert.equal((await flow.get(path, flow.other.cookie)).status, 404);
    const initial = await (await flow.get(path, flow.coach.cookie)).json();
    assert.equal(initial.analysis.status, 'not_requested');
    assert.equal(
      await db.sportsAnalysis.count({ where: { activityId: activity.id } }),
      0,
    );
    assert.equal(initial.series.channels[0].points.length, 61);
    assert.equal(
      (await flow.post(path, {}, flow.coach.cookie, 'invalid')).status,
      403,
    );
    assert.equal(
      (await flow.post(path, {}, flow.other.cookie, flow.other.csrf)).status,
      404,
    );
    const responses = await Promise.all([
      flow.post(path, {}, flow.coach.cookie, flow.coach.csrf),
      flow.post(path, {}, flow.coach.cookie, flow.coach.csrf),
    ]);
    assert.ok(responses.every((response) => response.status === 202));
    const [a, b] = await Promise.all(
      responses.map((response) => response.json()),
    );
    assert.equal(a.id, b.id);
    await runNext(app);
    const completed = await (await flow.get(path, flow.coach.cookie)).json();
    assert.equal(completed.analysis.status, 'completed');
    assert.equal(completed.analysis.result.eventCount, 3);
    assert.equal(
      completed.analysis.result.events[0].current.durationSeconds,
      230,
    );
    const body = {
      inputRevision: activity.revision,
      inputHash: activity.dataHash,
      segments: [
        { kind: 'splits', from: 0, to: 0 },
        { kind: 'splits', from: 1, to: 1 },
      ],
    };
    const response = await flow.post(
      `${path}/compare`,
      body,
      flow.coach.cookie,
      flow.coach.csrf,
    );
    assert.equal(response.status, 200);
    const comparison = await response.json();
    assert.equal(comparison.paceDeltaSecondsPerKm, 30);
    assert.equal(comparison.segments[0].basis, 'timer');
    assert.equal(
      (
        await flow.post(
          `${path}/compare`,
          body,
          flow.other.cookie,
          flow.other.csrf,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await flow.post(
          `${path}/compare`,
          { ...body, inputHash: 'b'.repeat(64) },
          flow.coach.cookie,
          flow.coach.csrf,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await flow.post(
          `${path}/compare`,
          { ...body, segments: [{ kind: 'time', from: 10, to: 0 }] },
          flow.coach.cookie,
          flow.coach.csrf,
        )
      ).status,
      400,
    );
    assert.equal(
      (await flow.get(`${path}?axis=bad`, flow.coach.cookie)).status,
      400,
    );
    assert.equal(
      (await flow.get(`${path}?eventPage=121`, flow.coach.cookie)).status,
      400,
    );
    const before = await db.sportsAnalysis.findUniqueOrThrow({
      where: { id: a.id },
    });
    await app.garmin.worker!.process(jobFor(a.id));
    const after = await db.sportsAnalysis.findUniqueOrThrow({
      where: { id: a.id },
    });
    assert.deepEqual(after.result, before.result);
    assert.equal(after.attempts, 1);
    await assert.rejects(
      db.sportsAnalysis.create({
        data: {
          coachId: flow.other.id,
          athleteId: flow.athlete.id,
          activityId: activity.id,
          inputRevision: 1,
          inputHash: 'c'.repeat(64),
          algorithmVersion: ALGORITHM_VERSION,
          namespace: app.config.GARMIN_QUEUE_NAMESPACE,
        },
      }),
    );
  } finally {
    await app.close();
  }
});
test('análise: lease expirado, nova revisão/obsolescência e recuperação de intenção sem job', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app),
      activity = await persist(app, flow),
      db = app.database.client;
    const seeded = await db.$transaction((tx) =>
      enqueueAnalysis(tx, activity, app.config.GARMIN_QUEUE_NAMESPACE),
    );
    assert.equal(seeded.jobId, null);
    await app.garmin.worker!.recoverIntents();
    assert.ok(
      (await db.sportsAnalysis.findUniqueOrThrow({ where: { id: seeded.id } }))
        .jobId,
    );
    await assert.rejects(app.garmin.worker!.process(jobFor(seeded.id, true)));
    let record = await db.sportsAnalysis.findUniqueOrThrow({
      where: { id: seeded.id },
    });
    assert.equal(record.status, 'retry');
    assert.equal(record.result, null);
    await app.garmin.worker!.process(jobFor(seeded.id));
    record = await db.sportsAnalysis.findUniqueOrThrow({
      where: { id: seeded.id },
    });
    assert.equal(record.status, 'completed');
    assert.equal(record.attempts, 2);
    const orphanActivity = await persist(app, flow);
    const orphan = await db.$transaction((tx) =>
      enqueueAnalysis(tx, orphanActivity, app.config.GARMIN_QUEUE_NAMESPACE),
    );
    await db.sportsAnalysis.update({
      where: { id: orphan.id },
      data: {
        status: 'processing',
        attempts: 5,
        runToken: randomUUID(),
        leaseUntil: new Date(0),
      },
    });
    await app.garmin.worker!.recoverIntents();
    const recovered = await db.sportsAnalysis.findUniqueOrThrow({
      where: { id: orphan.id },
    });
    assert.equal(recovered.status, 'failed');
    assert.equal(recovered.errorCode, 'retry_exhausted');

    const updated = await db.activity.update({
      where: { id: activity.id },
      data: { revision: 2, dataHash: digest('revision-two') },
    });
    const current = await (
      await flow.get(`/activities/${activity.id}/analysis`, flow.coach.cookie)
    ).json();
    assert.equal(current.analysis.obsolete, true);
    assert.equal(current.analysis.result, null);
    const next = await db.$transaction((tx) =>
      enqueueAnalysis(
        tx,
        updated,
        app.config.GARMIN_QUEUE_NAMESPACE,
        app.garmin.service.queue,
      ),
    );
    await db.activity.update({
      where: { id: activity.id },
      data: { revision: 3, dataHash: digest('revision-three') },
    });
    await app.garmin.worker!.process(jobFor(next.id));
    assert.equal(
      (await db.sportsAnalysis.findUniqueOrThrow({ where: { id: next.id } }))
        .status,
      'cancelled',
    );
    assert.equal(
      (await db.sportsAnalysis.findUniqueOrThrow({ where: { id: seeded.id } }))
        .status,
      'completed',
    );
  } finally {
    await app.close();
  }
});
test('análise: retirada durante cálculo cancela resultado tardio e bloqueia todas as consultas', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app),
      activity = await persist(app, flow),
      db = app.database.client;
    const analysis = await db.$transaction((tx) =>
      enqueueAnalysis(tx, activity, app.config.GARMIN_QUEUE_NAMESPACE),
    );
    const transaction = db.$transaction.bind(db);
    let paused = false;
    let release!: () => void, reached!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const entered = new Promise<void>((resolve) => {
      reached = resolve;
    });
    db.$transaction = (async (...args: unknown[]) => {
      const result = await Reflect.apply(transaction, db, args);
      if (
        !paused &&
        result &&
        typeof result === 'object' &&
        'analysis' in result
      ) {
        paused = true;
        reached();
        await gate;
      }
      return result;
    }) as typeof db.$transaction;
    const pending = app.garmin.worker!.process(jobFor(analysis.id));
    await entered;
    try {
      const redeemed = await flow.post('/public/withdrawal/redeem', {
        token: new URL(flow.withdrawalUrl).hash.slice(1),
      });
      const cookie = cookieOf(redeemed);
      const session = await (
        await flow.get('/public/withdrawal', cookie)
      ).json();
      assert.equal(
        (
          await flow.post(
            '/public/withdrawal/confirm',
            { confirm: true },
            cookie,
            session.csrf,
          )
        ).status,
        201,
      );
    } finally {
      release();
    }
    await pending;
    db.$transaction = transaction;
    const record = await db.sportsAnalysis.findUniqueOrThrow({
      where: { id: analysis.id },
    });
    for (const url of [
      '/athletes/' + activity.athleteId + '/assistant-history',
      '/activities/' + activity.id + '/analysis/assistant-history',
    ])
      assert.equal((await flow.get(url, flow.coach.cookie)).status, 404);
    assert.equal(record.status, 'cancelled');
    assert.equal(record.result, null);
    assert.equal(
      (await flow.get(`/activities/${activity.id}/analysis`, flow.coach.cookie))
        .status,
      404,
    );
    assert.equal(
      (
        await flow.post(
          `/activities/${activity.id}/analysis`,
          {},
          flow.coach.cookie,
          flow.coach.csrf,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await flow.post(
          `/activities/${activity.id}/analysis/compare`,
          {
            inputRevision: 1,
            inputHash: activity.dataHash,
            segments: [
              { kind: 'time', from: 0, to: 10 },
              { kind: 'time', from: 10, to: 20 },
            ],
          },
          flow.coach.cookie,
          flow.coach.csrf,
        )
      ).status,
      404,
    );
  } finally {
    await app.close();
  }
});
test('análise: intenção e job são atômicos quando o enfileiramento falha', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app),
      activity = await persist(app, flow),
      queue = app.garmin.service.queue!,
      db = app.database.client;
    const send = queue.sendAnalysis.bind(queue);
    queue.sendAnalysis = async (tx, id) => {
      await send(tx, id);
      throw new Error('controlled queue failure');
    };
    assert.equal(
      (
        await flow.post(
          `/activities/${activity.id}/analysis`,
          {},
          flow.coach.cookie,
          flow.coach.csrf,
        )
      ).status,
      503,
    );
    assert.equal(
      await db.sportsAnalysis.count({ where: { activityId: activity.id } }),
      0,
    );
    assert.equal((await queue.boss.fetch(queue.name)).length, 0);
    queue.sendAnalysis = send;
  } finally {
    await app.close();
  }
});

test('consultas do treinador persistem por treino, com isolamento, revisão e repetição segura', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app);
    const activity = await persist(app, flow);
    const second = await persist(app, flow);
    const base = '/activities/' + activity.id + '/analysis/assistant-';
    const history = base + 'history';
    const profile = '/athletes/' + activity.athleteId + '/assistant-history';
    const body = {
      requestId: randomUUID(),
      topic: 'pace',
      message: 'Como variou o ritmo?',
      local: true,
    };
    const send = () =>
      flow.post(base + 'review', body, flow.coach.cookie, flow.coach.csrf);
    assert.equal(
      (await flow.post(base + 'review', body, flow.coach.cookie, 'invalid'))
        .status,
      403,
    );
    assert.equal(
      (
        await flow.post(
          base + 'review',
          body,
          flow.other.cookie,
          flow.other.csrf,
        )
      ).status,
      404,
    );
    const replies = await Promise.all([send(), send()]);
    assert.deepEqual(
      replies.map((r) => r.status),
      [200, 200],
    );
    const [a, b] = await Promise.all(replies.map((r) => r.json()));
    assert.equal(a.id, b.id);
    assert.equal(a.snapshot.laps.length, 2);
    for (const url of [profile, history])
      assert.equal((await flow.get(url, flow.other.cookie)).status, 404);
    const read = async (url: string) =>
      (await flow.get(url, flow.coach.cookie)).json();
    const nextWorkout = await read(
      '/activities/' + second.id + '/analysis/assistant-history',
    );
    assert.deepEqual(nextWorkout.items, []);
    assert.deepEqual(nextWorkout.recentTopics, ['pace']);
    assert.ok(!JSON.stringify(nextWorkout).includes(body.message));
    const saved = await read(history);
    assert.equal(saved.items.length, 1);
    assert.equal(saved.items[0].outdated, false);
    assert.equal(saved.items[0].answer, a.answer);
    assert.equal(saved.items[0].message, body.message);
    assert.deepEqual(saved.topics, [{ topic: 'pace', _count: 1 }]);
    await app.database.client.activity.update({
      where: { id: activity.id },
      data: { revision: { increment: 1 } },
    });
    const list = await read(profile);
    assert.equal(list.total, 1);
    assert.equal(list.items[0].outdated, true);
    assert.equal((await read(history)).items[0].outdated, true);
    for (let i = 0; i < 10; i++) {
      const next = await flow.post(
        base + 'review',
        {
          ...body,
          requestId: randomUUID(),
          topic: 'summary',
          message: 'Resuma o treino',
        },
        flow.coach.cookie,
        flow.coach.csrf,
      );
      assert.equal(next.status, 200);
    }
    const recent = await read(history);
    assert.equal(recent.hasMore, true);
    assert.equal(recent.items.length, 10);
    const earlier = await read(history + '?before=' + recent.items[0].id);
    assert.equal(earlier.hasMore, false);
    assert.deepEqual(
      earlier.items.map((item: { id: string }) => item.id),
      [a.id],
    );
    const grouped = await read(profile);
    assert.equal(grouped.total, 1);
    assert.equal(grouped.items.length, 1);
    assert.equal(grouped.items[0].questionCount, 11);
    assert.equal(grouped.items[0].message, 'Resuma o treino');
    assert.equal(grouped.items[0].outdated, false);
    const others = [second];
    for (let i = 0; i < 4; i++) others.push(await persist(app, flow));
    for (const other of others) {
      const reply = await flow.post(
        '/activities/' + other.id + '/analysis/assistant-review',
        { ...body, requestId: randomUUID() },
        flow.coach.cookie,
        flow.coach.csrf,
      );
      assert.equal(reply.status, 200);
    }
    const first = await read(profile);
    assert.equal(first.total, 6);
    assert.deepEqual(
      first.items.map((item: { activity: { id: string } }) => item.activity.id),
      others.map((o) => o.id).reverse(),
    );
    const last = await read(profile + '?page=2');
    assert.equal(last.items.length, 1);
    assert.equal(last.items[0].activity.id, activity.id);
    assert.equal(last.items[0].questionCount, 11);
    await app.database.client.activity.deleteMany({
      where: { id: { in: others.map((o) => o.id) } },
    });
    await app.database.client.activity.delete({ where: { id: activity.id } });
    assert.equal((await read(profile)).total, 0);
  } finally {
    await app.close();
  }
});

test('conversa geral exige vínculo, separa os treinos e bloqueia envio real ao provedor', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app);
    const id = flow.athlete.id;
    const url = '/athletes/' + id + '/assistant';
    const read = async () => (await flow.get(url, flow.coach.cookie)).json();
    const payload = {
      message: 'Comparar volume semanal',
      requestId: randomUUID(),
      openAI: false,
    };
    const send = (body = payload) =>
      flow.post(url, body, flow.coach.cookie, flow.coach.csrf);
    assert.equal((await flow.get(url, flow.other.cookie)).status, 404);
    assert.equal(
      (await flow.post(url, payload, flow.other.cookie, flow.other.csrf))
        .status,
      404,
    );
    assert.equal(
      (await flow.post(url, payload, flow.coach.cookie, 'bad')).status,
      403,
    );
    assert.equal((await read()).items.length, 0);
    const a = await persist(app, flow);
    const b = await persist(app, flow);
    const db = app.database.client;
    await db.activity.update({
      where: { id: a.id },
      data: {
        startedAt: new Date(),
        distanceMeters: 2000,
        isSynthetic: false,
        source: 'manual_tcx',
      },
    });
    await db.activity.update({
      where: { id: b.id },
      data: { startedAt: new Date(), distanceMeters: 4000 },
    });
    const ctx = await read();
    assert.equal(ctx.canAsk, false);
    assert.match(ctx.summary, /1 treino · 2 km/);
    assert.equal((await send({ ...payload, openAI: true })).status, 403);
    const replies = await Promise.all([send(), send()]);
    assert.deepEqual(
      replies.map((r) => r.status),
      [200, 200],
    );
    const saved = await read();
    assert.equal(saved.items.length, 1);
    assert.match(saved.items[0].answer, /2 km/);
    assert.equal(saved.items[0].provider, 'Leitura local');
    assert.equal(
      (await send({ ...payload, message: 'Como foi o sono?' })).status,
      409,
    );
    assert.equal(
      (
        await send({
          ...payload,
          message: 'Como foi o sono?',
          requestId: randomUUID(),
        })
      ).status,
      200,
    );
    assert.match((await read()).items[1].answer, /Sem registros de sono/);
    const history = await (
      await flow.get(url + '-history', flow.coach.cookie)
    ).json();
    assert.equal(history.total, 0);
    assert.deepEqual(history.general, {
      message: 'Como foi o sono?',
      createdAt: (await read()).items[1].createdAt,
    });
    assert.equal(
      (await flow.get(url + '-history', flow.other.cookie)).status,
      404,
    );
    const trend = await send({
      ...payload,
      message: 'Como evoluiu o ritmo em 30 dias?',
      requestId: randomUUID(),
    });
    assert.match((await trend.json()).answer, /3:20 [/]km em 1 corrida/);
    await db.coachAthleteRelationship.update({
      where: { athleteId: id },
      data: { status: 'ended' },
    });
    assert.equal((await flow.get(url, flow.coach.cookie)).status, 404);
    assert.equal((await send()).status, 404);
  } finally {
    await app.close();
  }
});

test('piloto geral envia só métricas de teste e uma pergunta predefinida', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app);
    const activity = await persist(app, flow);
    const service = new AnalysisService(app.database.client, {
      ...app.config,
      NODE_ENV: 'development',
    });
    const scope = { coachId: flow.coach.id, athleteId: activity.athleteId };
    const message = 'Compare o desempenho de pessoa-sintetica';
    let calls = 0;
    const run = () =>
      askAthlete(
        service,
        scope,
        { message, requestId: randomUUID(), openAI: true },
        async () => {},
        {
          AI_PROVIDER: 'openai',
          OPENAI_API_KEY: 'fixture',
          OPENAI_MODEL: 'fixture',
        },
        async (_, opts) => {
          calls++;
          const body = JSON.parse(String(opts?.body));
          assert.equal(body.store, false);
          for (const forbidden of [
            'pessoa-sintetica',
            scope.athleteId,
            scope.coachId,
            activity.id,
          ])
            assert.equal(body.input.includes(forbidden), false);
          assert.match(body.input, /Corrida/);
          return Response.json({
            status: 'completed',
            output: [
              {
                type: 'message',
                role: 'assistant',
                content: [{ type: 'output_text', text: 'Resposta de teste' }],
              },
            ],
          });
        },
      );
    const result = await run();
    assert.equal(result.answer, 'Resposta de teste');
    await app.database.client.activity.update({
      where: { id: activity.id },
      data: { isSynthetic: false },
    });
    await assert.rejects(run(), /treinos de teste/);
    assert.equal(calls, 1);
  } finally {
    await app.close();
  }
});

test('consulta do gráfico usa amostras do trecho autorizado e preserva a seleção', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app);
    const a = await persist(app, flow);
    const base = '/activities/' + a.id + '/analysis/assistant-';
    const chart = {
      channel: 'heartRate',
      revision: a.revision,
      hash: a.dataHash,
      range: { kind: 'time', from: 10, to: 12 },
    };
    const body = {
      chart,
      message: 'Como variou a FC?',
      topic: 'effort',
      local: true,
      requestId: randomUUID(),
    };
    const send = (data: unknown) =>
      flow.post(base + 'review', data, flow.coach.cookie, flow.coach.csrf);
    assert.equal(
      (
        await flow.post(
          base + 'review',
          body,
          flow.other.cookie,
          flow.other.csrf,
        )
      ).status,
      404,
    );
    const result = await send(body);
    assert.equal(result.status, 200);
    const turn = await result.json();
    assert.match(turn.answer, /150 bpm → 152 bpm.*3 valores/);
    assert.equal((await (await send(body)).json()).id, turn.id);
    const point = { ...chart, range: { ...chart.range, to: 10 } };
    assert.equal((await send({ ...body, chart: point })).status, 409);
    const ask = (selection: unknown) =>
      send({ ...body, chart: selection, requestId: randomUUID() });
    assert.match(
      (await (await ask(point)).json()).answer,
      /150 bpm.*1 valor válido/,
    );
    assert.equal((await ask({ ...chart, hash: 'f'.repeat(64) })).status, 409);
    assert.equal(
      (await ask({ ...chart, range: { ...chart.range, to: 80 } })).status,
      400,
    );
    const distance = await ask({
      ...chart,
      range: { kind: 'distance', from: 40, to: 48 },
    });
    const byDistance = await distance.json();
    assert.equal(byDistance.answer, turn.answer);
    assert.equal(
      byDistance.snapshot.chartLabel,
      'Frequência cardíaca · 0,04 km a 0,048 km',
    );
    const history = await (
      await flow.get(base + 'history', flow.coach.cookie)
    ).json();
    assert.equal(history.items.length, 3);
    assert.ok(
      history.items.some(
        (t: typeof turn) =>
          t.snapshot.chartLabel === 'Frequência cardíaca · 10 s a 12 s',
      ),
    );
  } finally {
    await app.close();
  }
});

test('OpenAI contextual exige consentimento, separa conversas e descarta resposta após revogação', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const { contextualReview } =
      await import('./modules/sports-analysis/contextual-review.js');
    const { EmailInvitations } =
      await import('./modules/invitations/email-invitations.js');
    const { aiVersion, notesVersion } =
      await import('./modules/consents/ai-consent.js');
    const flow = await enrolledAthlete(app);
    const a = await persist(app, flow);
    const db = app.database.client;
    const service = new AnalysisService(db, app.config);
    const invites = new EmailInvitations(db, app.config);
    const token = randomUUID().replaceAll('-', '') + 'abcdefghijk';
    const coachId = flow.coach.id;
    const scope = { coachId, athleteId: a.athleteId };
    await db.activity.update({
      where: { id: a.id },
      data: { isSynthetic: false, source: 'manual_tcx' },
    });
    await db.invitation.create({
      data: {
        ...scope,
        purpose: 'email-accompaniment-v1',
        tokenHash: digest(token),
        consumedAt: new Date(),
        expiresAt: new Date(),
        recipientEmail: flow.athlete.email,
      },
    });
    const env = {
      BALDUCORE_AI_ENABLED: 'true',
      AI_PROVIDER: 'openai',
      OPENAI_API_KEY: 'test',
      OPENAI_MODEL: 'test',
    };
    const entries: {
      question: string;
      notes?: { text: string }[];
      history: unknown[];
      evidence: string[];
    }[] = [];
    let revoke = false;
    const send: typeof fetch = async (_, opts) => {
      const body = JSON.parse(String(opts?.body));
      assert.equal(body.store, false);
      for (const forbidden of [
        flow.athlete.email,
        'Participante',
        coachId,
        a.id,
        a.athleteId,
      ])
        assert.ok(!body.input.includes(forbidden));
      entries.push(JSON.parse(body.input));
      if (revoke) await invites.visit({ token }, 'revoke-ai');
      return Response.json({
        status: 'completed',
        output: [
          {
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text: 'Interpretação simulada.' }],
          },
        ],
      });
    };
    const target = { activityId: a.id };
    const payload = {
      contextual: true,
      message:
        'O que chama atenção em Participante ' + flow.athlete.email + '?',
      requestId: randomUUID(),
    };
    const ask = (data: unknown, owner = coachId) =>
      contextualReview(service, owner, target, data, async () => {}, env, send);
    await assert.rejects(ask(payload), /autorizar/);
    await assert.rejects(
      invites.visit({ token, version: 'invalid' }, 'authorize-ai'),
    );
    await invites.visit({ token, version: aiVersion }, 'authorize-ai');
    await assert.rejects(ask(payload, flow.other.id));
    assert.equal(entries.length, 0);
    const first = await ask(payload);
    assert.equal((await ask(payload)).id, first.id);
    assert.equal(entries.length, 1);
    assert.match(entries[0].question, /chama atenção/);
    const chart = {
      revision: a.revision,
      hash: a.dataHash,
      channel: 'heartRate',
      range: { kind: 'time', from: 10, to: 12 },
    };
    await ask({
      ...payload,
      message: 'Como isso se relaciona com o sono?',
      requestId: randomUUID(),
      chart,
    });
    assert.equal(entries[1].history.length, 1);
    assert.match(entries[1].evidence.join(' '), /150 bpm → 152 bpm/);
    await contextualReview(
      service,
      coachId,
      { athleteId: a.athleteId },
      payload,
      async () => {},
      env,
      send,
    );
    assert.equal(entries[2].history.length, 0);
    revoke = true;
    await assert.rejects(
      ask({ ...payload, requestId: randomUUID() }),
      /autorizar/,
    );
    assert.equal(await db.assistantTurn.count({ where: scope }), 2);
    await assert.rejects(ask(payload), /autorizar/);
    assert.equal(entries.length, 4);
    revoke = false;
    await invites.visit({ token, version: aiVersion }, 'authorize-ai');
    await ask({ ...payload, requestId: randomUUID() });
    assert.equal(entries[4].history.length, 0);
    const { coachNotes } = await import('./modules/coach-feedback/notes.js');
    const note = {
      id: randomUUID(),
      text: 'Observação do treino ' + flow.athlete.email,
      activityId: a.id,
      share: true,
    };
    await assert.rejects(
      coachNotes(db, coachId, a.athleteId, 'create', note),
      /autorizar/,
    );
    await assert.rejects(
      coachNotes(db, flow.other.id, a.athleteId, 'list', {}),
    );
    await assert.rejects(
      coachNotes(db, coachId, a.athleteId, 'create', {
        ...note,
        activityId: randomUUID(),
        share: false,
      }),
    );
    await invites.visit({ token, version: notesVersion }, 'authorize-ai');
    await coachNotes(db, coachId, a.athleteId, 'create', note);
    await coachNotes(db, coachId, a.athleteId, 'create', note);
    await coachNotes(db, coachId, a.athleteId, 'create', {
      ...note,
      id: randomUUID(),
      activityId: null,
      text: 'Nota geral',
    });
    await coachNotes(db, coachId, a.athleteId, 'create', {
      ...note,
      id: randomUUID(),
      text: 'Privada',
      share: false,
    });
    assert.equal(await db.coachNote.count({ where: scope }), 3);
    await ask({ ...payload, requestId: randomUUID() });
    assert.deepEqual(entries[5].notes?.map((n) => n.text).sort(), [
      'Nota geral',
      'Observação do treino [omitido]',
    ]);
    await contextualReview(
      service,
      coachId,
      { athleteId: a.athleteId },
      { ...payload, requestId: randomUUID() },
      async () => {},
      env,
      send,
    );
    assert.deepEqual(
      entries[6].notes?.map((n) => n.text),
      ['Nota geral'],
    );
    await coachNotes(db, coachId, a.athleteId, 'sharing', {
      id: note.id,
      share: false,
    });
    await ask({ ...payload, requestId: randomUUID() });
    assert.equal(entries[7].history.length, 0);
    assert.deepEqual(
      entries[7].notes?.map((n) => n.text),
      ['Nota geral'],
    );
    await invites.visit({ token, version: aiVersion }, 'authorize-ai');
    await ask({ ...payload, requestId: randomUUID() });
    assert.equal(entries[8].notes, undefined);
    await invites.visit({ token, version: notesVersion }, 'authorize-ai');
    await ask({ ...payload, requestId: randomUUID() });
    assert.equal(entries[9].notes, undefined);
    for (let i = 0; i < 4; i++) {
      await coachNotes(db, coachId, a.athleteId, 'create', {
        ...note,
        id: randomUUID(),
        text: 'Observação ' + i,
      });
    }
    await ask({ ...payload, requestId: randomUUID() });
    assert.equal(entries[10].notes?.length, 3);
    assert.ok(
      entries[10].notes?.every((n) => n.text.startsWith('Observação ')),
    );
    await invites.visit({ token }, 'revoke-ai');
    await assert.rejects(
      ask({ ...payload, requestId: randomUUID() }),
      /autorizar/,
    );
    assert.equal(entries.length, 11);
  } finally {
    await app.close();
  }
});

test('planejamento valida dias, duração e etapas da semana inteira', async () => {
  const { parseDraft } = await import('./modules/planning/draft-week.js');
  const options = {
    start: '2099-01-05',
    days: [0, 2],
    minutes: 60,
    sport: 'RUNNING' as const,
    goal: 'Ritmo' as const,
  };
  const session = (day: number, minutes: number) => ({
    day,
    name: 'Base',
    steps: [{ intensity: 'ACTIVE', minutes }],
  });
  const reply = (...sessions: unknown[]) =>
    JSON.stringify({ summary: 'Simulação', sessions });
  assert.throws(
    () =>
      parseDraft(reply(session(2, 20), session(0, 10)), {
        ...options,
        weeklyMinutes: 29,
      }),
    /limites/,
  );
  assert.deepEqual(
    parseDraft(reply(session(2, 20), session(0, 10)), options).sessions.map(
      (s) => s.date,
    ),
    ['2099-01-05', '2099-01-07'],
  );
  for (const result of [
    '{}',
    reply(session(1, 30)),
    reply(session(0, 10), session(0, 15)),
    reply({
      ...session(0, 31),
      steps: [...session(0, 31).steps, ...session(0, 30).steps],
    }),
    reply({ ...session(0, 10), id: 'extra' }),
  ])
    assert.throws(() => parseDraft(result, options), /limites/);
  assert.throws(
    () =>
      parseDraft(reply(session(0, 60)), { ...options, sport: 'LAP_SWIMMING' }),
    /limites/,
  );
});

test('planejamento OpenAI exige vínculo e autorização vigente e exclui identificadores', async () => {
  const { draftWeek } = await import('./modules/planning/draft-week.js');
  const { aiVersion } = await import('./modules/consents/ai-consent.js');
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app);
    const a = await persist(app, flow);
    const db = app.database.client;
    const service = new AnalysisService(db, app.config);
    const scope = { coachId: flow.coach.id, athleteId: a.athleteId };
    const invite = await db.invitation.create({
      data: {
        ...scope,
        purpose: 'email-accompaniment-v1',
        recipientEmail: flow.athlete.email,
        tokenHash: digest(randomUUID()),
        consumedAt: new Date(),
        expiresAt: new Date(),
      },
    });
    let calls = 0;
    const send: typeof fetch = async (_, opts) => {
      const body = JSON.parse(String(opts?.body));
      assert.equal(body.store, false);
      assert.equal(body.text.format.strict, true);
      for (const field of [
        a.id,
        scope.coachId,
        a.athleteId,
        flow.athlete.email,
        'Participante',
      ])
        assert.ok(!body.input.includes(field));
      if (++calls === 2)
        await db.invitation.update({
          where: { id: invite.id },
          data: { aiGrant: null },
        });
      return Response.json({
        status: 'completed',
        output: [
          {
            type: 'message',
            role: 'assistant',
            content: [
              {
                type: 'output_text',
                text: JSON.stringify({
                  summary: 'Simulação',
                  sessions: [
                    {
                      day: 0,
                      name: 'Corrida',
                      steps: [{ minutes: 20, intensity: 'ACTIVE' }],
                    },
                  ],
                }),
              },
            ],
          },
        ],
      });
    };
    const ask = (coachId = scope.coachId) =>
      draftWeek(
        service,
        { ...scope, coachId },
        {
          start: '2099-01-05',
          days: [0],
          minutes: 30,
          sport: 'RUNNING',
          goal: 'Ritmo',
        },
        async () => {},
        {
          BALDUCORE_AI_ENABLED: 'true',
          AI_PROVIDER: 'openai',
          OPENAI_API_KEY: 'fixture',
          OPENAI_MODEL: 'test',
        },
        send,
      );
    await assert.rejects(ask(), /autorizar/);
    await db.invitation.update({
      where: { id: invite.id },
      data: { aiGrant: aiVersion + ':' + randomUUID() },
    });
    await assert.rejects(ask(randomUUID()));
    await assert.rejects(ask(), /atividades reais/);
    await db.activity.update({
      where: { id: a.id },
      data: {
        source: 'manual_tcx',
        isSynthetic: false,
        startedAt: new Date(Date.now() - 60000),
      },
    });
    assert.equal(calls, 0);
    assert.equal((await ask()).sessions[0].date, '2099-01-05');
    await assert.rejects(ask(), /autorizar/);
    assert.equal(
      await db.auditLog.count({
        where: { resourceId: a.athleteId, action: 'planning.draft_generated' },
      }),
      1,
    );
  } finally {
    await app.close();
  }
});

test('ciclos isolam treinador, serializam alterações e agrupam somente registros reais da modalidade por semana local', async () => {
  const app = await createTestApp(0, undefined, 'demo', false, true);
  try {
    const flow = await enrolledAthlete(app);
    const { coach, other, athlete, get, post } = flow;
    const path = '/athletes/' + athlete.id + '/planning/cycles';
    const data = {
      start: '2025-01-06',
      targets: [90, 120, 0],
      sport: 'RUNNING',
      goal: 'Ritmo',
    };
    assert.equal((await get(path, other.cookie)).status, 404);
    assert.equal((await post(path, data, coach.cookie)).status, 403);
    const create = (start: string) =>
      post(path, { ...data, start }, coach.cookie, coach.csrf);
    assert.equal((await create('2025-01-07')).status, 400);
    const results = await Promise.all([create(data.start), create(data.start)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal((await create('2025-01-13')).status, 409);
    const db = app.database.client;
    for (const [i, time] of [
      '02:59',
      '03:00',
      '03:10',
      '03:20',
      '03:30',
    ].entries()) {
      const a = await persist(app, flow);
      await db.activity.update({
        where: { id: a.id },
        data: {
          startedAt: new Date('2025-01-13T' + time + 'Z'),
          isSynthetic: i === 3,
          durationSeconds: i === 2 ? null : 600,
          sport: i === 4 ? 'cycling' : 'running',
        },
      });
    }
    const [c] = await (await get(path, coach.cookie)).json();
    assert.equal(c.weeks[0].seconds, 600);
    assert.equal(c.weeks[1].count, 2);
    assert.equal(c.weeks[1].measured, 1);
    assert.equal(c.weeks[2], null);
    const edit = (method: string, version: number) =>
      fetch(app.base + path + '/' + c.id + '?version=' + version, {
        method,
        headers: {
          cookie: coach.cookie,
          origin: app.config.APP_ORIGIN,
          'x-csrf-token': coach.csrf,
          'content-type': 'application/json',
        },
        body: method === 'PUT' ? JSON.stringify(data) : undefined,
      });
    assert.deepEqual(
      (await Promise.all([edit('PUT', 1), edit('PUT', 1)]))
        .map((r) => r.status)
        .sort(),
      [200, 409],
    );
    assert.equal((await edit('DELETE', 1)).status, 409);
    assert.equal((await edit('DELETE', 2)).status, 204);
    assert.equal(await db.auditLog.count({ where: { resourceId: c.id } }), 3);
    await db.coachAthleteRelationship.update({
      where: { athleteId: athlete.id },
      data: { status: 'ended', endedAt: new Date() },
    });
    assert.equal((await create(data.start)).status, 404);
  } finally {
    await app.close();
  }
});
