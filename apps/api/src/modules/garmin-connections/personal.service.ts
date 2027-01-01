import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Config } from '../../config.js';
import type { IntegrationQueue } from '../activity-processing/queue.js';
import { decrypt, digest, encrypt } from '../auth/security.js';
import { LOCAL_ISSUER } from '../auth/local-credentials.js';
import { ProviderFailure } from './provider.js';
import {
  GarminPersonalProvider,
  type PersonalCredentials,
} from './personal-provider.js';
import {
  disconnectInTransaction,
  eligible,
  lockRelationship,
} from './lifecycle.js';
import { originalFit } from '../activities/original-fit.js';
import { decodeFit } from '../activities/fit-decoder.js';
import { replaceDetails } from '../activities/activity-data.js';
import {
  cancelAnalyses,
  enqueueAnalysis,
} from '../sports-analysis/processing.js';
import { projectConnection } from '../monitoring/projection.js';
import {
  PERSONAL_CONFIRMATION,
  PERSONAL_CONFIRMATION_HASH,
  PERSONAL_CONFIRMATION_VERSION,
} from './personal-confirmation.js';
const confirmation = z
  .object({
    athleteId: z.uuid(),
    confirmOwnData: z.literal(true),
    version: z.literal(PERSONAL_CONFIRMATION_VERSION),
  })
  .strict();
export class PersonalGarminService {
  constructor(
    readonly db: PrismaClient,
    readonly config: Config,
    readonly provider: GarminPersonalProvider,
    readonly queue?: IntegrationQueue,
  ) {}
  fingerprint() {
    return digest(
      `${this.config.AUTH_SECRET}:personal:${this.config.GARMIN_PERSONAL_API_KEY}`,
    );
  }
  private owner(coachId: string) {
    if (
      this.config.AUTH_MODE !== 'local' ||
      this.config.NODE_ENV === 'production' ||
      coachId !== this.config.GARMIN_PERSONAL_OWNER_COACH_ID
    )
      throw new NotFoundException('Acesso pessoal indisponível.');
  }
  private configured(coachId: string) {
    this.owner(coachId);
    if (
      this.config.GARMIN_PROVIDER !== 'personal' ||
      !this.config.GARMIN_PERSONAL_API_KEY ||
      !this.queue
    )
      throw new ServiceUnavailableException(
        'Configure a chave Garmin Personal privada e reinicie o ambiente local.',
      );
  }
  async status(coachId: string) {
    if (coachId !== this.config.GARMIN_PERSONAL_OWNER_COACH_ID)
      return { allowed: false };
    this.owner(coachId);
    const access = await this.db.personalDataAccess.findUnique({
      where: { coachId },
      include: {
        relationship: {
          include: {
            garminConnection: true,
            athlete: { select: { name: true } },
          },
        },
      },
    });
    const connection = access?.relationship.garminConnection;
    const event = connection
      ? await this.db.integrationEvent.findFirst({
          where: { connectionId: connection.id, kind: 'personal_sync' },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            errorCode: true,
            attempts: true,
            createdAt: true,
            processedAt: true,
          },
        })
      : null;
    const heartbeat = await this.db.workerHeartbeat.findUnique({
      where: { name: this.config.GARMIN_QUEUE_NAMESPACE },
    });
    const keyChanged = Boolean(
      access &&
      !access.withdrawnAt &&
      access.credentialFingerprint !== this.fingerprint(),
    );
    return {
      allowed: true,
      configured:
        this.config.GARMIN_PROVIDER === 'personal' &&
        Boolean(this.config.GARMIN_PERSONAL_API_KEY),
      confirmation: PERSONAL_CONFIRMATION,
      confirmationVersion: PERSONAL_CONFIRMATION_VERSION,
      athleteId: access?.athleteId ?? null,
      athleteName: access?.relationship.athlete.name ?? null,
      status:
        keyChanged ||
        (access &&
          !access.withdrawnAt &&
          access.confirmationVersion !== PERSONAL_CONFIRMATION_VERSION)
          ? 'error'
          : (connection?.status ?? 'not_connected'),
      active: Boolean(access && !access.withdrawnAt),
      lastError: keyChanged
        ? 'personal_key_changed'
        : (connection?.lastError ?? null),
      lastSyncedAt: connection?.lastSyncedAt ?? null,
      tokenExpiresAt: connection?.tokenExpiresAt ?? null,
      nextRequestAt: access?.nextRequestAt ?? null,
      workerOnline: Boolean(
        heartbeat && heartbeat.seenAt.getTime() > Date.now() - 15000,
      ),
      event,
      limit: 20,
    };
  }
  async connect(coachId: string, body: unknown) {
    this.configured(coachId);
    const parsed = confirmation.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        'Selecione o seu cadastro de aluno e confirme o uso dos seus dados neste teste.',
      );
    const athleteId = parsed.data.athleteId;
    const target = await this.db.coachAthleteRelationship.findUnique({
      where: { coachId_athleteId: { coachId, athleteId } },
    });
    if (!target) throw new NotFoundException('Aluno não encontrado.');
    if (target.status === 'ended')
      throw new ConflictException(
        'O vínculo deste aluno está encerrado. Revise o cadastro antes de conectar.',
      );
    const access = await this.db.personalDataAccess.findUnique({
      where: { coachId },
      include: {
        relationship: {
          include: {
            garminConnection: true,
            athlete: { select: { name: true } },
          },
        },
      },
    });
    if (access && access.athleteId !== athleteId)
      throw new ConflictException(
        'A chave deste piloto já está vinculada a outro aluno e não pode ser reassociada.',
      );
    if (access && !access.withdrawnAt) {
      if (access.credentialFingerprint !== this.fingerprint())
        throw new ConflictException(
          'A chave mudou. Desconecte o acesso anterior antes de conectar novamente.',
        );
      if (
        access.relationship.garminConnection?.status === 'connected' &&
        access.confirmationVersion === PERSONAL_CONFIRMATION_VERSION
      )
        return this.status(coachId);
    }
    const credentials = await this.provider
      .authorize(this.config.GARMIN_PERSONAL_API_KEY, this.fingerprint())
      .catch((error) => this.connectionFailure(error));
    await this.provider
      .validate(credentials)
      .catch((error) => this.connectionFailure(error));
    await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Coach" WHERE id=${coachId} FOR UPDATE`;
      const coach = await tx.coach.findUniqueOrThrow({
        where: { id: coachId },
      });
      if (!coach.enabled || coach.issuer !== LOCAL_ISSUER)
        throw new NotFoundException();
      let current = await tx.personalDataAccess.findUnique({
        where: { coachId },
      });
      if (current && current.athleteId !== athleteId)
        throw new ConflictException(
          'A chave deste piloto já foi vinculada a outro aluno.',
        );
      const scope = { coachId, athleteId };
      await lockRelationship(tx, scope);
      current = await tx.personalDataAccess.findUnique({ where: { coachId } });
      if (
        access &&
        (!current ||
          current.acceptedAt.getTime() !== access.acceptedAt.getTime() ||
          current.withdrawnAt?.getTime() !== access.withdrawnAt?.getTime())
      )
        throw new ConflictException(
          'O acesso foi alterado durante a conexão. Revise e confirme novamente.',
        );
      const existing = await tx.garminConnection.findUnique({
        where: { coachId_athleteId: scope },
      });
      if (
        access &&
        existing?.generation !==
          access.relationship.garminConnection?.generation
      )
        throw new ConflictException(
          'A conexão foi alterada. Confirme novamente.',
        );
      if (existing && existing.provider !== 'garmin_personal')
        throw new ConflictException('O perfil possui outra fonte Garmin.');
      if (
        current &&
        !current.withdrawnAt &&
        current.credentialFingerprint !== this.fingerprint()
      )
        throw new ConflictException('Desconecte antes de trocar a chave.');
      // Uma conexão concorrente que já concluiu não muda a geração nem cancela jobs.
      if (
        current &&
        !current.withdrawnAt &&
        existing?.status === 'connected' &&
        current.confirmationVersion === PERSONAL_CONFIRMATION_VERSION
      )
        return;
      const relationship = await tx.coachAthleteRelationship.findUniqueOrThrow({
        where: { coachId_athleteId: scope },
      });
      if (relationship.status === 'ended')
        throw new ConflictException('Vínculo encerrado durante a conexão.');
      await tx.coachAthleteRelationship.update({
        where: { coachId_athleteId: scope },
        data: { status: 'active', endedAt: null },
      });
      const data = {
        confirmationVersion: PERSONAL_CONFIRMATION_VERSION,
        confirmationHash: PERSONAL_CONFIRMATION_HASH,
        credentialFingerprint: this.fingerprint(),
        acceptedAt: new Date(),
        withdrawnAt: null,
        nextRequestAt: null,
      };
      await tx.personalDataAccess.upsert({
        where: { coachId },
        create: { ...scope, ...data },
        update: data,
      });
      const connection = await tx.garminConnection.upsert({
        where: { coachId_athleteId: scope },
        create: {
          ...scope,
          provider: 'garmin_personal',
          isSynthetic: false,
          status: 'connected',
          generation: 1,
          encryptedCredentials: encrypt(
            JSON.stringify(credentials),
            this.config.GARMIN_TOKEN_KEY,
          ),
          externalAccountHash: digest('personal:' + this.fingerprint()),
          tokenExpiresAt: new Date(credentials.expiresAt),
        },
        update: {
          status: 'connected',
          generation: { increment: 1 },
          encryptedCredentials: encrypt(
            JSON.stringify(credentials),
            this.config.GARMIN_TOKEN_KEY,
          ),
          externalAccountHash: digest('personal:' + this.fingerprint()),
          tokenExpiresAt: new Date(credentials.expiresAt),
          lastError: null,
          revocationStatus: 'none',
        },
      });
      await tx.auditLog.create({
        data: {
          coachId,
          action: 'garmin.personal.authorized',
          resourceId: connection.id,
        },
      });
      await projectConnection(tx, connection.id);
    });
    return this.status(coachId);
  }
  private connectionFailure(error: unknown): never {
    const code =
      error instanceof ProviderFailure
        ? error.code
        : 'personal_network_unavailable';
    throw new ServiceUnavailableException({
      message:
        code === 'personal_authorization_expired'
          ? 'Chave Garmin inválida, expirada ou revogada. Gere uma chave pessoal válida.'
          : code === 'personal_rate_limited'
            ? 'A Garmin limitou as consultas. Aguarde antes de tentar novamente.'
            : 'Não foi possível validar a conexão com a Garmin. Tente novamente.',
      code,
    });
  }
  async credentials(encrypted: string | null): Promise<PersonalCredentials> {
    let result: PersonalCredentials;
    try {
      result = JSON.parse(
        decrypt(encrypted ?? '', this.config.GARMIN_TOKEN_KEY),
      );
      if (
        !result.accessToken ||
        !result.expiresAt ||
        !Number.isFinite(Date.parse(result.expiresAt))
      )
        throw new Error();
    } catch {
      throw new ProviderFailure('personal_credentials_unreadable', false);
    }
    if (result.fingerprint !== this.fingerprint())
      throw new ProviderFailure('personal_key_changed', false);
    if (Date.parse(result.expiresAt) <= Date.now() + 60000)
      return this.provider.authorize(
        this.config.GARMIN_PERSONAL_API_KEY,
        this.fingerprint(),
      );
    return result;
  }
  sync(coachId: string) {
    return this.enqueueSync(coachId, false);
  }

  async syncIfDue() {
    await this.enqueueSync(this.config.GARMIN_PERSONAL_OWNER_COACH_ID, true);
  }

  private async enqueueSync(coachId: string, automatic: boolean) {
    this.configured(coachId);
    const skipped = { queued: false, eventId: '' };
    return this.db.$transaction(async (tx) => {
      const seed = await tx.personalDataAccess.findUnique({
        where: { coachId },
      });
      if (!seed) {
        if (automatic) return skipped;
        throw new ConflictException('Conecte sua Garmin primeiro.');
      }
      await lockRelationship(tx, seed);
      const access = await tx.personalDataAccess.findUnique({
        where: { coachId },
      });
      const connection = await tx.garminConnection.findUnique({
        where: { coachId_athleteId: { coachId, athleteId: seed.athleteId } },
      });
      if (
        !access ||
        access.withdrawnAt ||
        access.athleteId !== seed.athleteId ||
        access.credentialFingerprint !== this.fingerprint() ||
        connection?.provider !== 'garmin_personal' ||
        connection.status !== 'connected' ||
        !(await eligible(tx, access))
      ) {
        if (automatic) return skipped;
        throw new ConflictException(
          'Reconecte seu acesso pessoal antes de sincronizar.',
        );
      }
      if (automatic) {
        const cutoff = new Date(Date.now() - 15 * 60_000);
        if (
          (access.nextRequestAt && access.nextRequestAt > new Date()) ||
          (connection.lastSyncedAt && connection.lastSyncedAt > cutoff) ||
          (await tx.integrationEvent.count({
            where: {
              connectionId: connection.id,
              generation: connection.generation,
              kind: 'personal_sync',
              createdAt: { gt: cutoff },
            },
          }))
        )
          return skipped;
      }
      const pending = await tx.integrationEvent.findFirst({
        where: {
          connectionId: connection.id,
          kind: 'personal_sync',
          generation: connection.generation,
          status: { in: ['queued', 'processing', 'retry'] },
        },
      });
      if (pending) return { queued: true, eventId: pending.id };
      if (access.nextRequestAt && access.nextRequestAt > new Date())
        throw new ConflictException(
          'Aguarde um minuto entre as sincronizações.',
        );
      const event = await tx.integrationEvent.create({
        data: {
          coachId,
          athleteId: access.athleteId,
          connectionId: connection.id,
          generation: connection.generation,
          kind: 'personal_sync',
          deliveryId: randomUUID(),
          payloadHash: digest('personal-recent-20'),
          namespace: this.config.GARMIN_QUEUE_NAMESPACE,
        },
      });
      const jobId = await this.queue!.send(tx, event.id);
      await tx.integrationEvent.update({
        where: { id: event.id },
        data: { jobId },
      });
      await tx.auditLog.create({
        data: {
          coachId,
          action: automatic
            ? 'garmin.personal.auto-sync-requested'
            : 'garmin.personal.sync-requested',
          resourceId: event.id,
        },
      });
      return { queued: true, eventId: event.id };
    });
  }
  private readonly loading = new Map<string, Promise<void>>();
  async loadOriginal(coachId: string, id: string) {
    this.configured(coachId);
    const pending = this.loading.get(id);
    if (pending) return pending;
    const task = this.importOriginal(coachId, id).finally(() =>
      this.loading.delete(id),
    );
    this.loading.set(id, task);
    return task;
  }
  private async importOriginal(coachId: string, id: string) {
    const where = {
      id,
      coachId,
      source: 'garmin_personal',
      isSynthetic: false,
    };
    const activity = await this.db.activity.findFirst({
      where,
      include: { connection: true },
    });
    const connection = activity?.connection;
    const access = await this.db.personalDataAccess.findUnique({
      where: { coachId },
    });
    if (
      !activity ||
      !connection ||
      connection.provider !== 'garmin_personal' ||
      connection.status !== 'connected' ||
      !access ||
      access.withdrawnAt ||
      access.athleteId !== activity.athleteId ||
      access.credentialFingerprint !== this.fingerprint() ||
      !(await eligible(this.db, activity))
    )
      throw new NotFoundException();
    if (activity.originalFitHash) return;
    let data;
    let hash;
    try {
      const credentials = await this.credentials(
        connection.encryptedCredentials,
      );
      const fit = originalFit(
        await this.provider.original(credentials, activity.externalId),
      );
      hash = digest(fit.toString('base64'));
      data = await decodeFit(fit);
    } catch (error) {
      if (error instanceof ProviderFailure) this.connectionFailure(error);
      throw new ServiceUnavailableException(
        'Não foi possível ler as medições do arquivo Garmin desta atividade.',
      );
    }
    await this.db.$transaction(
      async (tx) => {
        await lockRelationship(tx, activity);
        const current = await tx.activity.findFirst({
          where,
          include: { connection: true },
        });
        const currentAccess = await tx.personalDataAccess.findUnique({
          where: { coachId },
        });
        if (
          !current ||
          current.connection?.status !== 'connected' ||
          current.connection.generation !== connection.generation ||
          !currentAccess ||
          currentAccess.withdrawnAt ||
          currentAccess.athleteId !== activity.athleteId ||
          currentAccess.credentialFingerprint !==
            access.credentialFingerprint ||
          !(await eligible(tx, activity))
        )
          throw new NotFoundException();
        if (current.originalFitHash) return;
        await replaceDetails(tx, current, data);
        const updated = await tx.activity.update({
          where: { id },
          data: {
            originalFitHash: hash,
            dataHash: digest(current.dataHash + hash),
            revision: { increment: 1 },
          },
        });
        await enqueueAnalysis(
          tx,
          updated,
          this.config.GARMIN_QUEUE_NAMESPACE,
          this.queue,
        );
        await tx.auditLog.create({
          data: {
            coachId,
            resourceId: id,
            action: 'garmin.personal.original-imported',
          },
        });
      },
      { timeout: 15000 },
    );
  }
  async disconnect(coachId: string) {
    this.owner(coachId);
    await this.db.$transaction(async (tx) => {
      const access = await tx.personalDataAccess.findUnique({
        where: { coachId },
      });
      if (!access) return;
      await lockRelationship(tx, access);
      await disconnectInTransaction(
        tx,
        access,
        this.config.GARMIN_QUEUE_NAMESPACE,
        this.queue,
      );
      await cancelAnalyses(tx, { coachId, athleteId: access.athleteId });
    });
    return { disconnected: true, remoteKeyRevoked: false };
  }
}
