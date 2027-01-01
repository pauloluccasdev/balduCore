import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestApp } from './test-support/test-app.js';
import { digest } from './modules/auth/security.js';

type App = Awaited<ReturnType<typeof createTestApp>>;
const cookieOf = (response: Response) =>
  response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
async function context(app: App) {
  const post = (
    path: string,
    body: unknown,
    cookie = '',
    csrf = '',
    origin = app.config.APP_ORIGIN,
  ) =>
    fetch(`${app.base}${path}`, {
      method: 'POST',
      headers: {
        origin,
        cookie,
        'content-type': 'application/json',
        ...(csrf ? { 'x-csrf-token': csrf } : {}),
      },
      body: JSON.stringify(body),
    });
  const login = async (account: string) => {
    const response = await post('/auth/demo', { account });
    const cookie = cookieOf(response);
    const session = await (
      await fetch(`${app.base}/auth/session`, { headers: { cookie } })
    ).json();
    return {
      cookie,
      csrf: session.csrf as string,
      id: session.coach.id as string,
    };
  };
  const coach = await login('1');
  const other = await login('2');
  const athleteResponse = await post(
    '/athletes',
    {
      name: 'Participante fictício',
      email: `invite-${randomUUID()}@example.test`,
    },
    coach.cookie,
    coach.csrf,
  );
  assert.equal(athleteResponse.status, 201);
  const athlete = await athleteResponse.json();
  const create = async () => {
    const response = await post(
      `/athletes/${athlete.id}/invitations`,
      {},
      coach.cookie,
      coach.csrf,
    );
    assert.equal(response.status, 201);
    return response.json();
  };
  const get = (path: string, cookie = '') =>
    fetch(`${app.base}${path}`, { headers: { cookie } });
  const redeem = async (invite: { url: string }) => {
    const response = await post('/public/invitation/redeem', {
      token: new URL(invite.url).hash.slice(1),
    });
    assert.equal(response.status, 201);
    const cookie = cookieOf(response);
    assert.match(response.headers.get('set-cookie')!, /HttpOnly/i);
    assert.doesNotMatch(
      response.headers.get('set-cookie')!,
      /balducore_session=/,
    );
    const session = await (await get('/public/enrollment', cookie)).json();
    return { cookie, session };
  };
  const code = async (invite: { id: string }) => {
    const list = await (
      await get(`/athletes/${athlete.id}/invitations`, coach.cookie)
    ).json();
    return list.items.find((item: { id: string }) => item.id === invite.id)
      .demoCode as string;
  };
  const acceptance = (session: {
    documents: { id: string; contentHash: string }[];
  }) => ({
    name: 'Nome confirmado fictício',
    email: athlete.email,
    accompaniment: true,
    dataSharing: true,
    documents: session.documents.map(({ id, contentHash }) => ({
      id,
      contentHash,
    })),
  });
  return { post, get, coach, other, athlete, create, redeem, code, acceptance };
}

test('convite demonstrativo: isolamento, aceites atômicos, evidências e encerramento público idempotente', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const c = await context(app);
    const path = `/athletes/${c.athlete.id}`;
    assert.equal(
      (await c.post(`${path}/invitations`, {}, c.other.cookie, c.other.csrf))
        .status,
      404,
    );
    assert.equal(
      (await c.get(`${path}/invitations`, c.other.cookie)).status,
      404,
    );
    assert.equal(
      (await c.post(`${path}/invitations`, {}, c.coach.cookie)).status,
      403,
    );
    const invite = await c.create();
    const rawToken = new URL(invite.url).hash.slice(1);
    const stored = await app.database.client.invitation.findUniqueOrThrow({
      where: { id: invite.id },
    });
    assert.equal(stored.tokenHash, digest(rawToken));
    assert.notEqual(stored.tokenHash, rawToken);
    assert.equal((await c.get('/public/invitation/redeem')).status, 404);
    for (let index = 0; index < 2; index++)
      assert.equal(
        (await c.post('/public/invitation/preview', { token: rawToken }))
          .status,
        201,
      );
    assert.equal(
      (
        await app.database.client.invitation.findUniqueOrThrow({
          where: { id: invite.id },
        })
      ).consumedAt,
      null,
    );
    const student = await c.redeem(invite);
    assert.equal((await c.get('/auth/session', student.cookie)).status, 401);
    assert.equal(student.session.verificationMode, 'demo');
    assert.equal(student.session.garminStatus, 'not_connected');
    assert.ok(!JSON.stringify(student.session).includes(c.athlete.email));
    assert.equal(student.session.code, undefined);
    const code = await c.code(invite);
    assert.match(code, /^\d{6}$/);
    const enrollment =
      await app.database.client.enrollmentSession.findUniqueOrThrow({
        where: { invitationId: invite.id },
      });
    assert.notEqual(enrollment.codeHash, digest(code));
    assert.notEqual(enrollment.encryptedCode, code);
    assert.equal(
      (
        await c.post(
          '/public/enrollment/accept',
          c.acceptance(student.session),
          student.cookie,
          student.session.csrf,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await c.post(
          '/public/enrollment/verify',
          { email: 'wrong@example.test', code },
          student.cookie,
          student.session.csrf,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await c.post(
          '/public/enrollment/verify',
          { email: c.athlete.email, code },
          student.cookie,
          student.session.csrf,
          'https://evil.test',
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await c.post(
          '/public/enrollment/verify',
          { email: c.athlete.email, code },
          student.cookie,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await c.post(
          '/public/enrollment/verify',
          { email: c.athlete.email, code },
          student.cookie,
          student.session.csrf,
        )
      ).status,
      201,
    );
    assert.equal(await c.code(invite), null);
    assert.equal(
      (
        await c.post(
          '/public/enrollment/accept',
          { ...c.acceptance(student.session), dataSharing: false },
          student.cookie,
          student.session.csrf,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await c.post(
          '/public/enrollment/accept',
          { ...c.acceptance(student.session), documents: [] },
          student.cookie,
          student.session.csrf,
        )
      ).status,
      400,
    );
    const tampered = c.acceptance(student.session);
    tampered.documents[0].contentHash = 'tampered';
    assert.equal(
      (
        await c.post(
          '/public/enrollment/accept',
          tampered,
          student.cookie,
          student.session.csrf,
        )
      ).status,
      409,
    );
    const responses = await Promise.all(
      [1, 2].map(() =>
        c.post(
          '/public/enrollment/accept',
          c.acceptance(student.session),
          student.cookie,
          student.session.csrf,
        ),
      ),
    );
    assert.deepEqual(
      responses.map((r) => r.status),
      [201, 201],
    );
    const results = await Promise.all(responses.map((r) => r.json()));
    const withdrawalUrl = results.find((r) => r.withdrawalUrl)
      .withdrawalUrl as string;
    assert.equal(
      await app.database.client.consentEvidence.count({
        where: { coachId: c.coach.id, athleteId: c.athlete.id },
      }),
      2,
    );
    const after = await (await c.get(path, c.coach.cookie)).json();
    assert.equal(after.relationship.status, 'active');
    assert.equal(after.name, 'Nome confirmado fictício');
    assert.equal(
      (await c.post(`${path}/invitations`, {}, c.coach.cookie, c.coach.csrf))
        .status,
      409,
    );
    assert.equal(
      (await c.post('/public/invitation/redeem', { token: rawToken })).status,
      410,
    );
    const withdrawalToken = new URL(withdrawalUrl).hash.slice(1);
    const withdrawalResponse = await c.post('/public/withdrawal/redeem', {
      token: withdrawalToken,
    });
    assert.equal(withdrawalResponse.status, 201);
    const withdrawalCookie = cookieOf(withdrawalResponse);
    const withdrawal = await (
      await c.get('/public/withdrawal', withdrawalCookie)
    ).json();
    assert.equal(
      (await c.get('/public/enrollment', withdrawalCookie)).status,
      410,
    );
    assert.equal(
      (
        await c.post(
          '/public/withdrawal/confirm',
          { confirm: false },
          withdrawalCookie,
          withdrawal.csrf,
        )
      ).status,
      400,
    );
    const ended = await Promise.all(
      [1, 2].map(() =>
        c.post(
          '/public/withdrawal/confirm',
          { confirm: true },
          withdrawalCookie,
          withdrawal.csrf,
        ),
      ),
    );
    assert.deepEqual(
      ended.map((r) => r.status),
      [201, 201],
    );
    const evidences = await app.database.client.consentEvidence.findMany({
      where: { coachId: c.coach.id, athleteId: c.athlete.id },
    });
    assert.equal(evidences.filter((e) => e.decision === 'accepted').length, 2);
    assert.equal(evidences.filter((e) => e.decision === 'withdrawn').length, 2);
    assert.ok(
      evidences.every((e) => e.isSynthetic && e.verificationMode === 'demo'),
    );
    assert.equal(
      (await (await c.get(path, c.coach.cookie)).json()).relationship.status,
      'ended',
    );
    assert.equal(
      (await c.post('/public/withdrawal/redeem', { token: withdrawalToken }))
        .status,
      410,
    );
    assert.equal(
      (await c.get('/public/enrollment', student.cookie)).status,
      410,
    );
    assert.equal(
      (
        await c.post(
          `${path}/withdrawal-link`,
          {},
          c.coach.cookie,
          c.coach.csrf,
        )
      ).status,
      409,
    );
  } finally {
    await app.close();
  }
});

test('concorrência no resgate e revogação de jornada: apenas um vencedor e nenhum aceite posterior', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const c = await context(app);
    const invite = await c.create();
    const token = new URL(invite.url).hash.slice(1);
    const responses = await Promise.all(
      [1, 2].map(() => c.post('/public/invitation/redeem', { token })),
    );
    assert.deepEqual(responses.map((r) => r.status).sort(), [201, 410]);
    const studentCookie = cookieOf(responses.find((r) => r.status === 201)!);
    const session = await (
      await c.get('/public/enrollment', studentCookie)
    ).json();
    assert.equal(
      await app.database.client.enrollmentSession.count({
        where: { invitationId: invite.id },
      }),
      1,
    );
    assert.equal(
      (
        await c.post(
          `/athletes/${c.athlete.id}/invitations/${invite.id}/revoke`,
          {},
          c.other.cookie,
          c.other.csrf,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await c.post(
          `/athletes/${c.athlete.id}/invitations/${invite.id}/revoke`,
          {},
          c.coach.cookie,
          c.coach.csrf,
        )
      ).status,
      201,
    );
    assert.equal(
      (await c.get('/public/enrollment', studentCookie)).status,
      410,
    );
    assert.equal(
      (
        await c.post(
          '/public/enrollment/accept',
          c.acceptance(session),
          studentCookie,
          session.csrf,
        )
      ).status,
      410,
    );
    assert.equal(
      await app.database.client.consentEvidence.count({
        where: { athleteId: c.athlete.id },
      }),
      0,
    );
    const old = await c.create();
    const newer = await c.create();
    assert.equal(
      (
        await c.post('/public/invitation/preview', {
          token: new URL(old.url).hash.slice(1),
        })
      ).status,
      410,
    );
    assert.equal(
      (
        await c.post('/public/invitation/preview', {
          token: new URL(newer.url).hash.slice(1),
        })
      ).status,
      201,
    );
  } finally {
    await app.close();
  }
});

test('expiração de convite, sessão e código; bloqueio após cinco erros; alteração do destinatário', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const c = await context(app);
    const expired = await c.create();
    await app.database.client.invitation.update({
      where: { id: expired.id },
      data: { expiresAt: new Date(0) },
    });
    assert.equal(
      (
        await c.post('/public/invitation/redeem', {
          token: new URL(expired.url).hash.slice(1),
        })
      ).status,
      410,
    );
    const invite = await c.create();
    const student = await c.redeem(invite);
    const code = await c.code(invite);
    const wrong = code === '000000' ? '000001' : '000000';
    for (let index = 0; index < 5; index++)
      assert.equal(
        (
          await c.post(
            '/public/enrollment/verify',
            { email: c.athlete.email, code: wrong },
            student.cookie,
            student.session.csrf,
          )
        ).status,
        400,
      );
    assert.equal(
      (
        await c.post(
          '/public/enrollment/verify',
          { email: c.athlete.email, code },
          student.cookie,
          student.session.csrf,
        )
      ).status,
      410,
    );
    assert.equal(
      (
        await app.database.client.enrollmentSession.findUniqueOrThrow({
          where: { invitationId: invite.id },
        })
      ).codeAttempts,
      5,
    );
    assert.equal(await c.code(invite), null);
    const codeExpiredInvite = await c.create();
    const codeExpiredStudent = await c.redeem(codeExpiredInvite);
    await app.database.client.enrollmentSession.update({
      where: { invitationId: codeExpiredInvite.id },
      data: { codeExpiresAt: new Date(0) },
    });
    assert.equal(
      (
        await c.post(
          '/public/enrollment/verify',
          { email: c.athlete.email, code: '123456' },
          codeExpiredStudent.cookie,
          codeExpiredStudent.session.csrf,
        )
      ).status,
      410,
    );
    await app.database.client.enrollmentSession.update({
      where: { invitationId: codeExpiredInvite.id },
      data: { expiresAt: new Date(0) },
    });
    assert.equal(
      (await c.get('/public/enrollment', codeExpiredStudent.cookie)).status,
      410,
    );
    const emailInvite = await c.create();
    const emailStudent = await c.redeem(emailInvite);
    const updated = await fetch(`${app.base}/athletes/${c.athlete.id}`, {
      method: 'PATCH',
      headers: {
        cookie: c.coach.cookie,
        origin: app.config.APP_ORIGIN,
        'x-csrf-token': c.coach.csrf,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        name: c.athlete.name,
        email: `changed-${randomUUID()}@example.test`,
        version: c.athlete.version,
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal(
      (await c.get('/public/enrollment', emailStudent.cookie)).status,
      410,
    );
    assert.equal(
      (
        await c.get(`/athletes/${c.athlete.id}/invitations`, c.coach.cookie)
      ).headers.get('cache-control'),
      'no-store',
    );
  } finally {
    await app.close();
  }
});

test('integridade de tenant/aluno nos consentimentos; reemissão e expiração do acesso de encerramento', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const c = await context(app);
    const invite = await c.create();
    const student = await c.redeem(invite);
    await c.post(
      '/public/enrollment/verify',
      { email: c.athlete.email, code: await c.code(invite) },
      student.cookie,
      student.session.csrf,
    );
    const accepted = await c.post(
      '/public/enrollment/accept',
      c.acceptance(student.session),
      student.cookie,
      student.session.csrf,
    );
    assert.equal(accepted.status, 201);
    const firstLink = (await accepted.json()).withdrawalUrl;
    const enrollment =
      await app.database.client.enrollmentSession.findUniqueOrThrow({
        where: { invitationId: invite.id },
      });
    const another = await c.post(
      '/athletes',
      {
        name: 'Outro aluno fictício',
        email: `another-${randomUUID()}@example.test`,
      },
      c.coach.cookie,
      c.coach.csrf,
    );
    const otherAthlete = await another.json();
    await assert.rejects(
      app.database.client.consentEvidence.create({
        data: {
          coachId: c.other.id,
          athleteId: c.athlete.id,
          enrollmentId: enrollment.id,
          documentId: student.session.documents[0].id,
          decision: 'withdrawn',
        },
      }),
      (error: unknown) =>
        Boolean(
          error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === 'P2003',
        ),
    );
    await assert.rejects(
      app.database.client.consentEvidence.create({
        data: {
          coachId: c.coach.id,
          athleteId: otherAthlete.id,
          enrollmentId: enrollment.id,
          documentId: student.session.documents[0].id,
          decision: 'withdrawn',
        },
      }),
      (error: unknown) =>
        Boolean(
          error &&
          typeof error === 'object' &&
          'code' in error &&
          error.code === 'P2003',
        ),
    );
    const firstSessionResponse = await c.post('/public/withdrawal/redeem', {
      token: new URL(firstLink).hash.slice(1),
    });
    const firstCookie = cookieOf(firstSessionResponse);
    assert.equal((await c.get('/public/withdrawal', firstCookie)).status, 200);
    assert.equal(
      (
        await c.post(
          `/athletes/${c.athlete.id}/withdrawal-link`,
          {},
          c.other.cookie,
          c.other.csrf,
        )
      ).status,
      404,
    );
    const renewed = await c.post(
      `/athletes/${c.athlete.id}/withdrawal-link`,
      {},
      c.coach.cookie,
      c.coach.csrf,
    );
    const renewedToken = new URL((await renewed.json()).url).hash.slice(1);
    assert.equal((await c.get('/public/withdrawal', firstCookie)).status, 410);
    const nextSessionResponse = await c.post('/public/withdrawal/redeem', {
      token: renewedToken,
    });
    const nextCookie = cookieOf(nextSessionResponse);
    await app.database.client.withdrawalAccess.update({
      where: { tokenHash: digest(renewedToken) },
      data: { sessionExpiresAt: new Date(0) },
    });
    assert.equal((await c.get('/public/withdrawal', nextCookie)).status, 410);
    assert.equal(
      (await c.get(`/athletes/${c.athlete.id}`, c.coach.cookie)).status,
      200,
    );
    const renewedAgain = await c.post(
      `/athletes/${c.athlete.id}/withdrawal-link`,
      {},
      c.coach.cookie,
      c.coach.csrf,
    );
    const expiredToken = new URL((await renewedAgain.json()).url).hash.slice(1);
    await app.database.client.withdrawalAccess.update({
      where: { tokenHash: digest(expiredToken) },
      data: { expiresAt: new Date(0) },
    });
    assert.equal(
      (await c.post('/public/withdrawal/redeem', { token: expiredToken }))
        .status,
      410,
    );
  } finally {
    await app.close();
  }
});

test('jornada simulada ausente no modo Google; entradas e rate limit públicos', async () => {
  const google = await createTestApp();
  try {
    assert.equal((await fetch(`${google.base}/public/enrollment`)).status, 404);
  } finally {
    await google.close();
  }
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const c = await context(app);
    assert.equal(
      (await c.post('/public/invitation/redeem', { token: 'invalid' })).status,
      400,
    );
    assert.equal(
      (
        await c.post('/public/invitation/redeem', {
          token: 'a'.repeat(43),
          athleteId: c.athlete.id,
        })
      ).status,
      400,
    );
    assert.equal(
      (await c.post('/public/invitation/redeem', { token: 'a'.repeat(43) }))
        .status,
      410,
    );
    let last = 0;
    for (let index = 0; index < 31; index++)
      last = (
        await c.post('/public/invitation/preview', { token: 'b'.repeat(43) })
      ).status;
    assert.equal(last, 429);
  } finally {
    await app.close();
  }
});

test('aceite concorrente com revogação permanece consistente; chave demo rotacionada não quebra o perfil', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const c = await context(app);
    const invite = await c.create();
    const student = await c.redeem(invite);
    const code = await c.code(invite);
    await c.post(
      '/public/enrollment/verify',
      { email: c.athlete.email, code },
      student.cookie,
      student.session.csrf,
    );
    const [accept, revoke] = await Promise.all([
      c.post(
        '/public/enrollment/accept',
        c.acceptance(student.session),
        student.cookie,
        student.session.csrf,
      ),
      c.post(
        `/athletes/${c.athlete.id}/invitations/${invite.id}/revoke`,
        {},
        c.coach.cookie,
        c.coach.csrf,
      ),
    ]);
    assert.equal(revoke.status, 201);
    assert.ok([201, 410].includes(accept.status));
    const athlete = await (
      await c.get(`/athletes/${c.athlete.id}`, c.coach.cookie)
    ).json();
    const acceptedCount = await app.database.client.consentEvidence.count({
      where: { athleteId: c.athlete.id, decision: 'accepted' },
    });
    assert.equal(
      athlete.relationship.status,
      accept.status === 201 ? 'active' : 'pending',
    );
    assert.equal(acceptedCount, accept.status === 201 ? 2 : 0);
    const second = await context(app);
    const secondInvite = await second.create();
    await second.redeem(secondInvite);
    const enrollment =
      await app.database.client.enrollmentSession.findUniqueOrThrow({
        where: { invitationId: secondInvite.id },
      });
    // Material de uma chave antiga não deve provocar erro 503 ao abrir o perfil.
    await app.database.client.enrollmentSession.update({
      where: { id: enrollment.id },
      data: { encryptedCode: 'unreadable-old-key' },
    });
    const response = await second.get(
      `/athletes/${second.athlete.id}/invitations`,
      second.coach.cookie,
    );
    assert.equal(response.status, 200);
    const item = (await response.json()).items.find(
      (i: { id: string }) => i.id === secondInvite.id,
    );
    assert.equal(item.demoCode, null);
    assert.equal(item.codeUnavailable, true);
  } finally {
    await app.close();
  }
});

test('convite por e-mail isola treinador, substitui token e encerra vínculo sem autorizar Garmin', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const { athlete, coach, other } = await context(app);
    const { EmailInvitations } =
      await import('./modules/invitations/email-invitations.js');
    let token = '';
    const service = new EmailInvitations(app.database.client, app.config, {
      async send(message) {
        assert.equal(message.to, athlete.email);
        token = message.text!.match(/#([A-Za-z0-9_-]{43})/)![1];
        return { status: 'accepted' };
      },
    });
    await assert.rejects(service.send(other.id, athlete.id));
    await service.send(coach.id, athlete.id);
    const old = token;
    await service.send(coach.id, athlete.id);
    await assert.rejects(service.visit({ token: old }, 'accept'));
    assert.equal((await service.visit({ token }, 'preview')).accepted, false);
    const results = await Promise.allSettled([
      service.visit({ token }, 'accept'),
      service.visit({ token }, 'accept'),
    ]);
    assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(
      await app.database.client.consentEvidence.count({
        where: { athleteId: athlete.id },
      }),
      0,
    );
    await service.visit({ token }, 'end');
    await assert.rejects(service.visit({ token }, 'preview'));
  } finally {
    await app.close();
  }
});

test('OAuth Business vincula aceite, navegador e state e rejeita reutilização', async (t) => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const { athlete, coach } = await context(app);
    const { EmailInvitations } =
      await import('./modules/invitations/email-invitations.js');
    const { BusinessRegistration } =
      await import('./modules/garmin-connections/business-registration.js');
    const { GarminBusinessOAuth } =
      await import('./modules/garmin-connections/business-oauth.js');
    let token = '';
    const email = new EmailInvitations(app.database.client, app.config, {
      async send(message) {
        token = message.text!.match(/#([A-Za-z0-9_-]{43})/)![1];
        return { status: 'accepted' };
      },
    });
    await email.send(coach.id, athlete.id);
    const config = {
      ...app.config,
      GARMIN_BUSINESS_CLIENT_ID: 'test-client',
      GARMIN_BUSINESS_CLIENT_SECRET: 'test-secret',
    };
    let calls = 0;
    const oauth = new GarminBusinessOAuth(config, async (url) => {
      calls++;
      const path = new URL(String(url)).pathname;
      if (path.endsWith('/token'))
        return Response.json({
          access_token: 'fake-access',
          refresh_token: 'fake-refresh',
          expires_in: 3600,
          refresh_token_expires_in: 7200,
        });
      if (path.endsWith('/id')) return Response.json({ userId: athlete.id });
      assert.ok(path.endsWith('/permissions'));
      return Response.json(['ACTIVITY_EXPORT']);
    });
    const flow = new BusinessRegistration(app.database.client, config, oauth);
    await assert.rejects(flow.start(token));
    await email.visit({ token }, 'accept');
    const attempt = await flow.start(token);
    const state = new URL(attempt.url).searchParams.get('state')!;
    await assert.rejects(flow.finish(state, 'code', 'invalid'));
    assert.equal(calls, 0);
    await flow.finish(state, 'code', attempt.browser);
    assert.equal(
      (await email.visit({ token }, 'preview')).garminConnected,
      true,
    );
    await assert.rejects(flow.finish(state, 'code', attempt.browser));
    assert.equal(calls, 3);
    const connection =
      await app.database.client.garminConnection.findUniqueOrThrow({
        where: {
          coachId_athleteId: { coachId: coach.id, athleteId: athlete.id },
        },
      });
    assert.equal(connection.status, 'connected');
    assert.equal(connection.isSynthetic, false);
    assert.ok(!connection.encryptedCredentials!.includes('fake-access'));
    const { receiveBusinessPush, processBusinessPush } =
      await import('./modules/garmin-connections/business-push.js');
    const batch = {
      activities: [
        {
          userId: athlete.id,
          summaryId: 'example-summary',
          activityId: 785,
          activityName: 'Rodagem',
          activityType: 'RUNNING',
          startTimeInSeconds: 1798286400,
          durationInSeconds: 1800,
          distanceInMeters: 5000,
        },
      ],
    };
    await Promise.all([
      receiveBusinessPush(app.garmin.service, batch),
      receiveBusinessPush(app.garmin.service, batch),
    ]);
    const events = await app.database.client.integrationEvent.findMany({
      where: { connectionId: connection.id, kind: 'business_activity' },
    });
    assert.equal(events.length, 1);
    await processBusinessPush(app.garmin.service, events[0], false);
    await processBusinessPush(app.garmin.service, events[0], false);
    const activity = await app.database.client.activity.findFirstOrThrow({
      where: { connectionId: connection.id, externalId: '785' },
    });
    assert.equal(activity.name, 'Rodagem');
    assert.equal(activity.coachId, coach.id);
    assert.equal(activity.source, 'garmin_business');
    assert.equal(activity.revision, 1);
    const { sampleActivity } = await import('./test-support/fit-fixture.js');
    await receiveBusinessPush(app.garmin.service, {
      activityFiles: [
        {
          userId: athlete.id,
          summaryId: 'example-file',
          activityId: 785,
          fileType: 'FIT',
          callbackURL:
            'https://apis.garmin.com/wellness-api/rest/activityFile?id=785&token=test',
        },
      ],
    });
    const fit = await app.database.client.integrationEvent.findFirstOrThrow({
      where: { connectionId: connection.id, kind: 'business_file' },
    });
    const download = t.mock.method(
      globalThis,
      'fetch',
      async () => new Response(Uint8Array.from(sampleActivity())),
    );
    try {
      await processBusinessPush(app.garmin.service, fit, false);
      await processBusinessPush(app.garmin.service, fit, false);
      assert.equal(download.mock.callCount(), 1);
      assert.ok(
        (await app.database.client.activitySample.count({
          where: { activityId: activity.id },
        })) > 0,
      );
    } finally {
      download.mock.restore();
    }

    const { TrainingController } =
      await import('./modules/garmin-connections/training.controller.js');
    const plan = {
      id: randomUUID(),
      sport: 'RUNNING',
      date: '2027-01-08',
      name: 'Treino teste',
      steps: [{ intensity: 'ACTIVE', minutes: 30 }],
    };
    const controller = new TrainingController(
      {
        authenticate: async () => ({ coachId: coach.id }),
        verifyMutation: () => {},
      } as never,
      app.garmin.service,
    );
    await assert.rejects(
      controller.publish({} as never, athlete.id, plan),
      /autorizar o envio/,
    );
    const { decrypt, encrypt } = await import('./modules/auth/security.js');
    const credentials = JSON.parse(
      decrypt(connection.encryptedCredentials!, config.GARMIN_TOKEN_KEY),
    );
    const health = {
      dailies: [
        {
          userId: athlete.id,
          summaryId: 'd1',
          calendarDate: '2026-12-27',
          steps: 0,
        },
      ],
      sleeps: [
        {
          userId: athlete.id,
          summaryId: 's1',
          calendarDate: '2026-12-27',
          durationInSeconds: 26640,
          overallSleepScore: { value: 80 },
        },
      ],
    };
    await receiveBusinessPush(app.garmin.service, health);
    assert.equal(
      await app.database.client.integrationEvent.count({
        where: { connectionId: connection.id, kind: 'business_daily' },
      }),
      0,
    );
    credentials.permissions.push('HEALTH_EXPORT');
    credentials.permissions.push('WORKOUT_IMPORT');
    await app.database.client.garminConnection.update({
      where: { id: connection.id },
      data: {
        encryptedCredentials: encrypt(
          JSON.stringify(credentials),
          config.GARMIN_TOKEN_KEY,
        ),
      },
    });
    await receiveBusinessPush(app.garmin.service, health);
    await receiveBusinessPush(app.garmin.service, {
      dailies: [{ ...health.dailies[0], steps: 4200 }],
    });
    const healthEvents = await app.database.client.integrationEvent.findMany({
      where: {
        connectionId: connection.id,
        kind: { in: ['business_daily', 'business_sleep'] },
      },
      orderBy: { createdAt: 'desc' },
    });
    for (const event of healthEvents)
      await processBusinessPush(app.garmin.service, event, false);
    const { WellnessController } =
      await import('./modules/garmin-connections/wellness.js');
    const wellness = new WellnessController(
      { authenticate: async () => ({ coachId: coach.id }) } as never,
      app.garmin.service,
    );
    const result = await wellness.list({} as never, athlete.id, {});
    assert.deepEqual(result.items, [
      { day: '2026-12-27', steps: 4200, sleepSeconds: 26640, sleepScore: 80 },
    ]);
    let creates = 0,
      schedules = 0;
    const remote = t.mock.method(
      globalThis,
      'fetch',
      async (url: string, init: RequestInit) => {
        if (url.endsWith('/workout/v2')) {
          creates++;
          return Response.json({ workoutId: 123 });
        }
        assert.ok(url.endsWith('/schedule/'));
        assert.deepEqual(JSON.parse(String(init.body)), {
          workoutId: 123,
          date: plan.date,
        });
        schedules++;
        return new Response(null, { status: schedules === 1 ? 429 : 204 });
      },
    );
    try {
      await assert.rejects(
        controller.publish({} as never, athlete.id, plan),
        /Limite de envios/,
      );
      await controller.publish({} as never, athlete.id, plan);
      await controller.publish({} as never, athlete.id, plan);
      assert.deepEqual([creates, schedules], [1, 2]);
    } finally {
      remote.mock.restore();
    }
  } finally {
    await app.close();
  }
});

test('exclusão de aluno exige CSRF e titularidade e invalida o convite', async () => {
  const app = await createTestApp(0, undefined, 'demo');
  try {
    const { coach, other, athlete, create } = await context(app);
    const invite = await create();
    const remove = (cookie: string, csrf: string) =>
      fetch(app.base + '/athletes/' + athlete.id, {
        method: 'DELETE',
        headers: {
          cookie,
          origin: app.config.APP_ORIGIN,
          'x-csrf-token': csrf,
        },
      });
    assert.equal((await remove(coach.cookie, 'incorreto')).status, 403);
    assert.equal((await remove(other.cookie, other.csrf)).status, 404);
    assert.equal((await remove(coach.cookie, coach.csrf)).status, 204);
    assert.equal(
      await app.database.client.invitation.count({ where: { id: invite.id } }),
      0,
    );
    assert.equal(
      await app.database.client.athlete.count({ where: { id: athlete.id } }),
      0,
    );
    assert.equal(
      await app.database.client.auditLog.count({
        where: {
          coachId: coach.id,
          resourceId: athlete.id,
          action: 'athlete.deleted',
        },
      }),
      1,
    );
  } finally {
    await app.close();
  }
});
