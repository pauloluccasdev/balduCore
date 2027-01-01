import { daily, sleep, healthPermission, storeWellness } from './wellness.js';
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import { BlockList, isIPv4 } from 'node:net';
import type { Request } from 'express';
import { z } from 'zod';
import { GarminService } from './garmin.service.js';
import { digest, encrypt, decrypt } from '../auth/security.js';
import { disconnectInTransaction, lockRelationship } from './lifecycle.js';
import {
  summaryData,
  replaceDetails,
  activityDataSchema,
  FIT_LIMITS,
} from '../activities/activity-data.js';
import { decodeFit } from '../activities/fit-decoder.js';
import { originalFit } from '../activities/original-fit.js';
import { enqueueAnalysis } from '../sports-analysis/processing.js';
import type { IntegrationEvent } from '../../generated/prisma/client.js';
import { GarminBusinessOAuth } from './business-oauth.js';

const networks = new BlockList();
for (const [ip, prefix] of [
  ['204.77.162.0', 23],
  ['98.199.124.0', 23],
  ['185.132.79.0', 24],
  ['208.65.206.0', 23],
  ['185.207.94.0', 23],
  ['198.233.176.0', 24],
] as const)
  networks.addSubnet(ip, prefix, 'ipv4');
export function garminSender(address: string | undefined) {
  const ip = address?.replace(/^::ffff:/, '') ?? '';
  return isIPv4(ip) && networks.check(ip, 'ipv4');
}
// Production uses Railway HTTP ingress and an isolated, trusted service network.
export function garminRequestAllowed(req: IncomingMessage) {
  if (process.env.GARMIN_INGRESS !== 'railway') {
    return garminSender(req.socket.remoteAddress);
  }
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  const address = req.headers['x-real-ip'];
  return Boolean(domain && !process.env.RAILWAY_TCP_PROXY_DOMAIN &&
    req.headers.host === domain &&
    req.headers['x-forwarded-proto'] === 'https' &&
    typeof address === 'string' && garminSender(address));
}
const id = z
  .union([z.string().min(1).max(128), z.number().int().nonnegative()])
  .transform(String);
const summary = z.object({
  userId: z.string().min(1).max(128),
  summaryId: id,
  activityId: id.optional(),
  activityName: z.string().max(256).optional(),
  activityType: z.string(),
  startTimeInSeconds: z.number().int().nonnegative().max(253402300799),
  durationInSeconds: z.number().nonnegative().optional(),
  distanceInMeters: z.number().nonnegative().optional(),
  averageHeartRateInBeatsPerMinute: z.number().optional(),
  maxHeartRateInBeatsPerMinute: z.number().optional(),
  totalElevationGainInMeters: z.number().optional(),
});
const file = summary
  .pick({ userId: true, summaryId: true, activityName: true })
  .extend({ activityId: id, fileType: z.string(), callbackURL: z.url() });
const batch = z
  .object({
    dailies: z.array(daily).optional(),
    sleeps: z.array(sleep).optional(),
    activities: z.array(summary).optional(),
    manuallyUpdatedActivities: z.array(summary).optional(),
    activityFiles: z.array(file).optional(),
  })
  .strict();
type RecordData = z.infer<typeof summary> | z.infer<typeof file>;
function fileUrl(raw: string) {
  const url = new URL(raw);
  if (
    url.origin !== 'https://apis.garmin.com' ||
    url.username ||
    url.password ||
    url.pathname !== '/wellness-api/rest/activityFile' ||
    !url.searchParams.get('id') ||
    !url.searchParams.get('token')
  )
    throw new BadRequestException('URL de atividade inválida.');
  return url;
}
export async function receiveBusinessPush(
  service: GarminService,
  body: unknown,
) {
  const parsed = batch.safeParse(body);
  if (!parsed.success) throw new BadRequestException('Entrega inválida.');
  for (const [type, records] of Object.entries(parsed.data)) {
    for (const row of records) {
      const isFile = 'callbackURL' in row;
      if (isFile) {
        if (row.fileType.toUpperCase() !== 'FIT') continue;
        fileUrl(row.callbackURL);
      }
      const connection = await service.db.garminConnection.findUnique({
        where: { externalAccountHash: digest(row.userId) },
      });
      if (
        !connection ||
        connection.provider !== 'garmin_business' ||
        connection.status !== 'connected'
      )
        continue;
      const raw = JSON.stringify(row),
        hash = digest(raw);
      await service.db.$transaction(async (tx) => {
        if ((await lockRelationship(tx, connection)) !== 'active') return;
        const current = await tx.garminConnection.findUnique({
          where: { id: connection.id },
        });
        if (
          current?.status !== 'connected' ||
          current.generation !== connection.generation
        )
          return;
        const isHealth = type === 'dailies' || type === 'sleeps';
        if (
          isHealth &&
          (!current.encryptedCredentials ||
            !healthPermission(
              current.encryptedCredentials,
              service.config.GARMIN_TOKEN_KEY,
            ))
        )
          return;
        const kind =
            type === 'dailies'
              ? 'business_daily'
              : type === 'sleeps'
                ? 'business_sleep'
                : isFile
                  ? 'business_file'
                  : 'business_activity',
          deliveryId = isFile ? row.summaryId : row.summaryId + ':' + hash;
        await tx.garminConnection.update({
          where: { id: current.id },
          data: { lastReceivedAt: new Date() },
        });
        await tx.integrationEvent.createMany({
          skipDuplicates: true,
          data: {
            coachId: current.coachId,
            athleteId: current.athleteId,
            connectionId: current.id,
            generation: current.generation,
            kind,
            deliveryId,
            payloadHash: hash,
            encryptedPayload: encrypt(raw, service.config.GARMIN_TOKEN_KEY),
            namespace: service.config.GARMIN_QUEUE_NAMESPACE,
          },
        });
      });
    }
  }
}
@Controller('garmin/business')
export class BusinessPushController {
  constructor(@Inject(GarminService) private service: GarminService) {}
  @Post('permissions')
  @HttpCode(200)
  async permissions(@Req() req: Request, @Body() body: unknown) {
    await this.updateRegistration(req, body, false);
  }
  @Post('deregistration')
  @HttpCode(200)
  async deregister(@Req() req: Request, @Body() body: unknown) {
    await this.updateRegistration(req, body, true);
  }
  private async updateRegistration(
    req: Request,
    body: unknown,
    removed: boolean,
  ) {
    if (!garminRequestAllowed(req)) throw new ForbiddenException();
    // Only identity is consumed from the notification. Read current grants from Garmin.
    const entries = z
      .record(
        z.string(),
        z.array(z.object({ userId: z.string().min(1).max(128) })),
      )
      .safeParse(body);
    if (!entries.success) throw new BadRequestException('Entrega inválida.');
    for (const userId of new Set(
      Object.values(entries.data)
        .flat()
        .map((row) => row.userId),
    )) {
      const conn = await this.service.db.garminConnection.findUnique({
        where: { externalAccountHash: digest(userId) },
      });
      if (!conn || conn.provider !== 'garmin_business') continue;
      await this.service.db.$transaction(
        async (tx) => {
          await lockRelationship(tx, conn);
          const current = await tx.garminConnection.findUnique({
            where: { id: conn.id },
          });
          if (
            current?.generation !== conn.generation ||
            current.status !== 'connected' ||
            !current.encryptedCredentials
          )
            return;
          if (removed) {
            await disconnectInTransaction(
              tx,
              conn,
              this.service.config.GARMIN_QUEUE_NAMESPACE,
              this.service.queue,
              true,
            );
            return;
          }
          const oauth = new GarminBusinessOAuth(this.service.config);
          let creds = JSON.parse(
            decrypt(
              current.encryptedCredentials,
              this.service.config.GARMIN_TOKEN_KEY,
            ),
          );
          if (creds.expiresAt < Date.now() + 30000)
            creds = { ...creds, ...(await oauth.refresh(creds.refreshToken)) };
          creds.permissions = await oauth.permissions(creds.accessToken);
          if (!creds.permissions.includes('ACTIVITY_EXPORT')) {
            await disconnectInTransaction(
              tx,
              conn,
              this.service.config.GARMIN_QUEUE_NAMESPACE,
              this.service.queue,
              true,
            );
            return;
          }
          await tx.garminConnection.update({
            where: { id: conn.id },
            data: {
              tokenExpiresAt: new Date(creds.expiresAt),
              encryptedCredentials: encrypt(
                JSON.stringify(creds),
                this.service.config.GARMIN_TOKEN_KEY,
              ),
            },
          });
        },
        { timeout: 20000 },
      );
    }
  }
  @Post('push') @HttpCode(200) async push(
    @Req() request: Request,
    @Body() body: unknown,
  ) {
    if (!garminRequestAllowed(request))
      throw new ForbiddenException();
    await receiveBusinessPush(this.service, body);
    return { accepted: true };
  }
}

export async function processBusinessPush(
  service: GarminService,
  event: IntegrationEvent,
  lastAttempt: boolean,
) {
  try {
    await service.db.$transaction(
      async (tx) => {
        const status = await lockRelationship(tx, event);
        const current = await tx.integrationEvent.findUniqueOrThrow({
          where: { id: event.id },
        });
        if (
          !['queued', 'retry'].includes(current.status) ||
          !current.encryptedPayload
        )
          return;
        const conn = await tx.garminConnection.findUniqueOrThrow({
          where: { id: event.connectionId },
        });
        if (
          status !== 'active' ||
          conn.provider !== 'garmin_business' ||
          conn.status !== 'connected' ||
          conn.generation !== event.generation ||
          !conn.encryptedCredentials
        ) {
          await tx.integrationEvent.update({
            where: { id: event.id },
            data: { status: 'cancelled', encryptedPayload: null },
          });
          return;
        }
        if (
          event.kind === 'business_daily' ||
          event.kind === 'business_sleep'
        ) {
          if (
            healthPermission(
              conn.encryptedCredentials,
              service.config.GARMIN_TOKEN_KEY,
            )
          ) {
            await storeWellness(
              tx,
              current,
              JSON.parse(
                decrypt(
                  current.encryptedPayload,
                  service.config.GARMIN_TOKEN_KEY,
                ),
              ),
            );
          }
          await tx.integrationEvent.update({
            where: { id: current.id },
            data: {
              status: 'processed',
              processedAt: new Date(),
              encryptedPayload: null,
            },
          });
          return;
        }
        const row: RecordData & { downloadedFit?: string } = JSON.parse(
          decrypt(current.encryptedPayload, service.config.GARMIN_TOKEN_KEY),
        );
        const where = {
          connectionId_generation_externalId: {
            connectionId: conn.id,
            generation: conn.generation,
            externalId: row.activityId ?? row.summaryId,
          },
        };
        const existing = await tx.activity.findUnique({ where });
        const isFile = 'callbackURL' in row;
        let data;
        if (isFile) {
          if (!row.downloadedFit) {
            const key =
              'business-fit:' +
              digest(service.config.GARMIN_BUSINESS_CLIENT_ID);
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
            const bucket = await tx.rateLimitBucket.findUnique({
              where: { key },
            });
            if (bucket && bucket.expiresAt > new Date()) {
              const jobId = await service.queue!.send(
                tx,
                event.id,
                bucket.expiresAt,
              );
              await tx.integrationEvent.update({
                where: { id: event.id },
                data: { jobId },
              });
              return;
            }
            const expiresAt = new Date(Date.now() + 1250);
            await tx.rateLimitBucket.upsert({
              where: { key },
              create: { key, expiresAt },
              update: { expiresAt },
            });
            let cred = JSON.parse(
              decrypt(
                conn.encryptedCredentials,
                service.config.GARMIN_TOKEN_KEY,
              ),
            );
            if (cred.expiresAt < Date.now() + 30000) {
              cred = {
                ...cred,
                ...(await new GarminBusinessOAuth(service.config).refresh(
                  cred.refreshToken,
                )),
              };
              await tx.garminConnection.update({
                where: { id: conn.id },
                data: {
                  encryptedCredentials: encrypt(
                    JSON.stringify(cred),
                    service.config.GARMIN_TOKEN_KEY,
                  ),
                  tokenExpiresAt: new Date(cred.expiresAt),
                },
              });
            }
            const response = await fetch(fileUrl(row.callbackURL), {
              redirect: 'error',
              headers: { Authorization: 'Bearer ' + cred.accessToken },
              signal: AbortSignal.timeout(6000),
            });
            if (!response.ok || !response.body)
              throw new Error('garmin_file_unavailable');
            const chunks: Buffer[] = [];
            let size = 0;
            for await (const chunk of response.body) {
              size += chunk.length;
              if (size > FIT_LIMITS.bytes) throw new Error('garmin_file_limit');
              chunks.push(Buffer.from(chunk));
            }
            const jobId = await service.queue!.send(tx, event.id);
            await tx.integrationEvent.update({
              where: { id: event.id },
              data: {
                jobId,
                encryptedPayload: encrypt(
                  JSON.stringify({
                    ...row,
                    callbackURL: '',
                    downloadedFit: Buffer.concat(chunks).toString('base64'),
                  }),
                  service.config.GARMIN_TOKEN_KEY,
                ),
              },
            });
            return;
          }
          data = await decodeFit(
            originalFit(Buffer.from(row.downloadedFit, 'base64')),
          );
          data.name = row.activityName || existing?.name || data.name;
        } else {
          const sport = row.activityType.toLowerCase();
          data = activityDataSchema.parse({
            name: row.activityName || undefined,
            sport: /running/.test(sport)
              ? 'running'
              : /cycling|biking/.test(sport)
                ? 'cycling'
                : /swimming/.test(sport)
                  ? 'swimming'
                  : /walking/.test(sport)
                    ? 'walking'
                    : 'other',
            startedAt: new Date(row.startTimeInSeconds * 1000).toISOString(),
            durationSeconds: row.durationInSeconds,
            distanceMeters: row.distanceInMeters,
            avgHeartRateBpm: row.averageHeartRateInBeatsPerMinute,
            maxHeartRateBpm: row.maxHeartRateInBeatsPerMinute,
            totalAscentMeters: row.totalElevationGainInMeters,
          });
        }
        const scope = { coachId: conn.coachId, athleteId: conn.athleteId };
        const normalized = summaryData(data);
        const values =
          existing && !isFile
            ? {
                name: data.name ?? existing.name,
                distanceMeters: data.distanceMeters ?? existing.distanceMeters,
                durationSeconds:
                  data.durationSeconds ?? existing.durationSeconds,
                avgHeartRateBpm:
                  data.avgHeartRateBpm ?? existing.avgHeartRateBpm,
                maxHeartRateBpm:
                  data.maxHeartRateBpm ?? existing.maxHeartRateBpm,
              }
            : normalized;
        const activity = await tx.activity.upsert({
          where,
          create: {
            ...scope,
            ...where.connectionId_generation_externalId,
            ...normalized,
            revision: 1,
            source: 'garmin_business',
            isSynthetic: false,
            dataHash: current.payloadHash,
          },
          update: {
            ...values,
            revision: { increment: 1 },
            dataHash: current.payloadHash,
          },
        });
        if (isFile)
          await replaceDetails(tx, { ...scope, id: activity.id }, data);
        await enqueueAnalysis(tx, activity, current.namespace, service.queue);
        await tx.garminConnection.update({
          where: { id: conn.id },
          data: { lastSyncedAt: new Date() },
        });
        await tx.integrationEvent.update({
          where: { id: event.id },
          data: {
            status: 'processed',
            processedAt: new Date(),
            encryptedPayload: null,
          },
        });
      },
      { timeout: 25000 },
    );
  } catch {
    await service.db.integrationEvent.updateMany({
      where: { id: event.id, status: { in: ['queued', 'retry'] } },
      data: {
        attempts: { increment: 1 },
        status: lastAttempt ? 'failed' : 'retry',
        errorCode: 'business_processing_failed',
        ...(lastAttempt ? { encryptedPayload: null } : {}),
      },
    });
    throw new Error('business_processing_failed');
  }
}
