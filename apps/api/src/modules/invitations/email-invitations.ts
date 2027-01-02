import {
  aiStatement,
  aiVersion,
  notesVersion,
  notesStatement,
  allowsNotes,
} from '../consents/ai-consent.js';
import { randomUUID } from 'node:crypto';
import { decrypt } from '../auth/security.js';
import { GarminBusinessOAuth } from '../garmin-connections/business-oauth.js';
import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  GoneException,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import { AuthService } from '../auth/auth.service.js';
import { digest, randomToken } from '../auth/security.js';
import { input } from '../athletes/athletes.service.js';
import { LucxEmailRelay } from '../email/lucx-relay.js';

import { cancelAnalyses } from '../sports-analysis/processing.js';
import { cancelFitImports } from '../activities/fit-processing.js';
import { disconnectInTransaction } from '../garmin-connections/lifecycle.js';
import type { IntegrationQueue } from '../activity-processing/queue.js';

const purpose = 'email-accompaniment-v1';
const tokenSchema = z
  .object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
  .strict();
export const invitationStatement =
  'Aceito o vínculo de acompanhamento com o treinador indicado neste convite. A conexão com a Garmin exige autorização separada.';
export class EmailInvitations {
  constructor(
    private db: PrismaClient,
    private config: Config,
    private relay: Pick<LucxEmailRelay, 'send'> = new LucxEmailRelay(config),
    private queue?: IntegrationQueue,
  ) {}
  async send(coachId: string, athleteId: string) {
    const token = randomToken();
    const invite = await this.db.$transaction(async (tx) => {
      const [link] = await tx.$queryRaw<
        { status: string }[]
      >`SELECT status FROM "CoachAthleteRelationship" WHERE "coachId"=${coachId} AND "athleteId"=${athleteId} FOR UPDATE`;
      if (!link) throw new NotFoundException('Aluno não encontrado.');
      if (link.status !== 'pending')
        throw new ConflictException('O vínculo precisa estar pendente.');
      const athlete = await tx.athlete.findUniqueOrThrow({
        where: { coachId_id: { coachId, id: athleteId } },
      });
      await tx.invitation.updateMany({
        where: {
          coachId,
          athleteId,
          purpose,
          revokedAt: null,
          consumedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      const record = await tx.invitation.create({
        data: {
          coachId,
          athleteId,
          purpose,
          recipientEmail: athlete.email,
          tokenHash: digest(token),
          expiresAt: new Date(Date.now() + 48 * 3600000),
        },
        include: { relationship: { include: { coach: true } } },
      });
      await tx.auditLog.create({
        data: {
          coachId,
          resourceId: record.id,
          action: 'invitation.email.requested',
        },
      });
      return record;
    });
    try {
      await this.relay.send({
        to: invite.recipientEmail,
        subject: 'Convite para acompanhamento no BalduCore',
        text: `${invite.relationship.coach.name} convidou você para acompanhamento no BalduCore. Confira e aceite em até 48 horas:\n${this.config.APP_ORIGIN}/convite/email#${token}\nGuarde este e-mail. Depois do aceite, este mesmo link permite gerenciar a autorização opcional da OpenAI e encerrar o acompanhamento. Se não reconhecer o treinador, ignore o convite.`,
      });
    } catch {
      throw new ServiceUnavailableException(
        'Envio sem confirmação. Ao emitir outro convite, o link anterior será invalidado.',
      );
    }
    return { status: 'accepted' };
  }
  async visit(
    body: unknown,
    action: 'preview' | 'accept' | 'end' | 'authorize-ai' | 'revoke-ai',
  ) {
    const parsed =
      action === 'authorize-ai'
        ? input(
            tokenSchema.extend({ version: z.enum([aiVersion, notesVersion]) }),
            body,
          )
        : { ...input(tokenSchema, body), version: null };
    const { token, version } = parsed;
    return this.db.$transaction(async (tx) => {
      const seed = await tx.invitation.findUnique({
        where: { tokenHash: digest(token) },
        select: { coachId: true, athleteId: true, id: true, purpose: true },
      });
      const unavailable = () =>
        new GoneException('Convite expirado, substituído ou já utilizado.');
      if (!seed || seed.purpose !== purpose) throw unavailable();
      await tx.$queryRaw`SELECT id FROM "CoachAthleteRelationship" WHERE "coachId"=${seed.coachId} AND "athleteId"=${seed.athleteId} FOR UPDATE`;
      const row = await tx.invitation.findUniqueOrThrow({
        where: { id: seed.id },
        include: {
          relationship: {
            include: {
              athlete: true,
              coach: true,
              garminConnection: { select: { status: true, provider: true } },
            },
          },
        },
      });
      if (
        row.revokedAt ||
        (row.consumedAt
          ? row.relationship.status !== 'active'
          : row.expiresAt <= new Date() ||
            row.relationship.status !== 'pending') ||
        !row.relationship.coach.enabled ||
        row.recipientEmail !== row.relationship.athlete.email
      )
        throw unavailable();
      let notesAuthorized = allowsNotes(row.aiGrant);
      let aiAuthorized =
        notesAuthorized || !!row.aiGrant?.startsWith(aiVersion + ':');
      if (action === 'authorize-ai' || action === 'revoke-ai') {
        if (!row.consumedAt) throw unavailable();
        const enable = action === 'authorize-ai';
        if (
          enable !== aiAuthorized ||
          (enable && notesAuthorized !== (version === notesVersion))
        ) {
          await tx.invitation.update({
            where: { id: row.id },
            data: { aiGrant: enable ? version + ':' + randomUUID() : null },
          });
          await tx.auditLog.create({
            data: {
              coachId: row.coachId,
              resourceId: row.id,
              action:
                'assistant.consent.' +
                (enable
                  ? notesAuthorized
                    ? 'notes-withdrawn'
                    : 'accepted'
                  : 'withdrawn') +
                '.' +
                (version ?? (notesAuthorized ? notesVersion : aiVersion)),
            },
          });
          aiAuthorized = enable;
          notesAuthorized = enable && version === notesVersion;
        }
      }
      if (action === 'end') {
        if (!row.consumedAt) throw unavailable();
        const scope = { coachId: row.coachId, athleteId: row.athleteId };
        const connection = await tx.garminConnection.findUnique({
          where: { coachId_athleteId: scope },
        });
        if (
          connection?.provider === 'garmin_business' &&
          connection.encryptedCredentials
        ) {
          await new GarminBusinessOAuth(this.config).revoke(
            JSON.parse(
              decrypt(
                connection.encryptedCredentials,
                this.config.GARMIN_TOKEN_KEY,
              ),
            ),
          );
        }
        await cancelAnalyses(tx, scope);
        await cancelFitImports(tx, scope);
        await disconnectInTransaction(
          tx,
          scope,
          this.config.GARMIN_QUEUE_NAMESPACE,
          this.queue,
        );
        await tx.coachAthleteRelationship.update({
          where: { id: row.relationship.id },
          data: { status: 'ended', endedAt: new Date() },
        });
        await tx.invitation.updateMany({
          where: { ...scope, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.auditLog.create({
          data: {
            coachId: row.coachId,
            resourceId: row.id,
            action: 'invitation.email.accompaniment.ended',
          },
        });
      }
      if (action === 'accept') {
        if (row.consumedAt) throw unavailable();
        await tx.invitation.update({
          where: { id: row.id },
          data: { consumedAt: new Date() },
        });
        await tx.coachAthleteRelationship.update({
          where: { id: row.relationship.id },
          data: { status: 'active' },
        });
        await tx.auditLog.create({
          data: {
            coachId: row.coachId,
            resourceId: row.id,
            action: 'invitation.email.accompaniment.accepted.v1',
          },
        });
      }
      return {
        aiAuthorized,
        notesStatement,
        notesVersion,
        notesAuthorized,
        aiStatement,
        aiVersion,
        coachName: row.relationship.coach.name,
        garminConnected:
          action !== 'end' &&
          row.relationship.garminConnection?.provider === 'garmin_business' &&
          row.relationship.garminConnection.status === 'connected',
        businessAvailable: Boolean(this.config.GARMIN_BUSINESS_CLIENT_ID),
        statement: invitationStatement,
        accepted: action === 'accept' || Boolean(row.consumedAt),
      };
    });
  }
}
@Controller()
export class EmailInvitationController {
  constructor(
    @Inject(AuthService) private auth: AuthService,
    @Inject(EmailInvitations) private invites: EmailInvitations,
  ) {}
  @Post('athletes/:id/email-invitations')
  async send(@Req() req: Request, @Param('id') id: string) {
    const user = await this.auth.authenticate(req);
    this.auth.verifyMutation(req, user);
    await this.auth.rateLimit(req, 'email-invites:' + user.coachId, 10);
    return this.invites.send(user.coachId, id);
  }
  private async protect(req: Request) {
    if (req.headers.origin !== this.auth.config.APP_ORIGIN)
      throw new ForbiddenException();
    await this.auth.rateLimit(req, 'email-invite-public', 30);
  }
  @Post('public/email-invitations/preview')
  async preview(@Req() req: Request, @Body() body: unknown) {
    await this.protect(req);
    return this.invites.visit(body, 'preview');
  }
  @Post('public/email-invitations/accept')
  async accept(@Req() req: Request, @Body() body: unknown) {
    await this.protect(req);
    return this.invites.visit(body, 'accept');
  }
  @Post('public/email-invitations/authorize-ai')
  async authorizeAI(@Req() req: Request, @Body() body: unknown) {
    await this.protect(req);
    return this.invites.visit(body, 'authorize-ai');
  }
  @Post('public/email-invitations/revoke-ai')
  async revokeAI(@Req() req: Request, @Body() body: unknown) {
    await this.protect(req);
    return this.invites.visit(body, 'revoke-ai');
  }
  @Post('public/email-invitations/end')
  async end(@Req() req: Request, @Body() body: unknown) {
    await this.protect(req);
    return this.invites.visit(body, 'end');
  }
}
