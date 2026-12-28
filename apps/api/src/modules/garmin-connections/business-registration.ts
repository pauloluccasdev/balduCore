import { ConflictException, ForbiddenException } from '@nestjs/common';
import { z } from 'zod';
import type { PrismaClient, Prisma } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import { randomToken, digest, encrypt, decrypt } from '../auth/security.js';
import { lockRelationship } from './lifecycle.js';
import { GarminBusinessOAuth, GarminExchangeError } from './business-oauth.js';

export class BusinessRegistration {
  constructor(
    private db: PrismaClient,
    private config: Config,
    private oauth = new GarminBusinessOAuth(config),
  ) {}
  private async eligible(tx: Prisma.TransactionClient, id: string) {
    const invite = await tx.invitation.findUnique({
      where: { id },
      include: { relationship: { include: { athlete: true, coach: true } } },
    });
    if (
      !invite ||
      invite.purpose !== 'email-accompaniment-v1' ||
      !invite.consumedAt ||
      invite.revokedAt ||
      invite.relationship.status !== 'active' ||
      !invite.relationship.coach.enabled ||
      invite.recipientEmail !== invite.relationship.athlete.email
    )
      throw new ForbiddenException('Convite indisponível.');
    return invite;
  }
  async start(token: string) {
    const state = randomToken(),
      verifier = randomToken(),
      expiresAt = new Date(Date.now() + 600000);
    const browser = encrypt(
      JSON.stringify({ state, verifier }),
      this.config.GARMIN_TOKEN_KEY,
    );
    await this.db.$transaction(async (tx) => {
      const seed = await tx.invitation.findUnique({
        where: { tokenHash: digest(token) },
      });
      if (!seed) throw new ForbiddenException();
      const scope = { coachId: seed.coachId, athleteId: seed.athleteId };
      await lockRelationship(tx, scope);
      await this.eligible(tx, seed.id);
      const current = await tx.garminConnection.findUnique({
        where: { coachId_athleteId: scope },
      });
      if (
        current &&
        (current.provider !== 'garmin_business' ||
          current.status === 'connected')
      )
        throw new ConflictException('Já existe uma conexão para este aluno.');
      const conn = await tx.garminConnection.upsert({
        where: { coachId_athleteId: scope },
        create: {
          ...scope,
          provider: 'garmin_business',
          isSynthetic: false,
          status: 'awaiting_authorization',
          generation: 1,
        },
        update: {
          status: 'awaiting_authorization',
          generation: { increment: 1 },
        },
      });
      const enrollment = await tx.enrollmentSession.upsert({
        where: { invitationId: seed.id },
        create: {
          ...scope,
          invitationId: seed.id,
          tokenHash: digest(randomToken()),
          verifiedAt: seed.consumedAt,
          acceptedAt: seed.consumedAt,
          expiresAt,
          codeExpiresAt: expiresAt,
        },
        update: { expiresAt },
      });
      await tx.garminAuthorizationAttempt.create({
        data: {
          ...scope,
          connectionId: conn.id,
          enrollmentId: enrollment.id,
          browserHash: digest(browser),
          stateHash: digest(state),
          generation: conn.generation,
          expiresAt,
        },
      });
    });
    return { url: this.oauth.authorize(state, verifier), browser };
  }
  async finish(state: string, code: string, browser: string) {
    const attempt = await this.db.garminAuthorizationAttempt.findUnique({
      where: { stateHash: digest(state) },
      include: { enrollment: true, connection: true },
    });
    if (
      !attempt ||
      attempt.browserHash !== digest(browser) ||
      attempt.connection.provider !== 'garmin_business' ||
      attempt.connection.generation !== attempt.generation
    )
      throw new ForbiddenException();
    const proof = z
      .object({ state: z.literal(state), verifier: z.string() })
      .parse(JSON.parse(decrypt(browser, this.config.GARMIN_TOKEN_KEY)));
    const claimed = await this.db.garminAuthorizationAttempt.updateMany({
      where: {
        id: attempt.id,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date(), outcome: 'exchanging' },
    });
    if (!claimed.count) throw new ForbiddenException();
    try {
      const credentials = await this.oauth.exchange(code, proof.verifier);
      await this.db.$transaction(async (tx) => {
        const scope = {
          coachId: attempt.coachId,
          athleteId: attempt.athleteId,
        };
        await lockRelationship(tx, scope);
        await this.eligible(tx, attempt.enrollment.invitationId);
        const updated = await tx.garminConnection.updateMany({
          where: {
            id: attempt.connectionId,
            generation: attempt.generation,
            status: 'awaiting_authorization',
          },
          data: {
            status: 'connected',
            externalAccountHash: digest(credentials.accountId),
            encryptedCredentials: encrypt(
              JSON.stringify(credentials),
              this.config.GARMIN_TOKEN_KEY,
            ),
            tokenExpiresAt: new Date(credentials.expiresAt),
            credentialVersion: { increment: 1 },
          },
        });
        if (!updated.count) throw new ConflictException();
        await tx.garminAuthorizationAttempt.update({
          where: { id: attempt.id },
          data: { outcome: 'connected' },
        });
        await tx.auditLog.create({
          data: {
            coachId: scope.coachId,
            resourceId: attempt.connectionId,
            action: 'garmin.business.connected',
          },
        });
      });
    } catch (error) {
      const outcome =
        error instanceof GarminExchangeError
          ? [error.stage, error.upstreamStatus ?? 'unavailable'].join('_')
          : error instanceof ConflictException
            ? 'conflict'
            : 'completion_failed';
      await this.db.garminAuthorizationAttempt.updateMany({
        where: { id: attempt.id, outcome: 'exchanging' },
        data: { outcome },
      });
      throw error;
    }
  }
}
