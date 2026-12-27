import { Prisma } from '../../generated/prisma/client.js';
import {
  PERSONAL_CONFIRMATION_HASH,
  PERSONAL_CONFIRMATION_VERSION,
} from './personal-confirmation.js';
import { DEMO_DOCUMENTS } from '../consents/consents.service.js';
// Mesma política para listagens e autorização de recursos esportivos.
export const visibleRelationship: Prisma.CoachAthleteRelationshipWhereInput = {
  status: 'active',
  coach: { enabled: true },
  OR: [
    {
      garminConnection: {
        is: {
          provider: 'garmin_business',
          status: 'connected',
          isSynthetic: false,
        },
      },
      invitations: {
        some: {
          purpose: 'email-accompaniment-v1',
          revokedAt: null,
          consumedAt: { not: null },
        },
      },
    },
    {
      personalDataAccess: {
        is: {
          withdrawnAt: null,
          confirmationHash: PERSONAL_CONFIRMATION_HASH,
          confirmationVersion: PERSONAL_CONFIRMATION_VERSION,
        },
      },
      coach: { issuer: 'urn:balducore:local' },
    },
    {
      AND: DEMO_DOCUMENTS.map((doc) => ({
        consents: { some: { documentId: doc.id, decision: 'accepted' } },
      })),
      NOT: {
        consents: {
          some: {
            documentId: { in: DEMO_DOCUMENTS.map((doc) => doc.id) },
            decision: 'withdrawn',
          },
        },
      },
    },
  ],
};
// Aliases internos fixos: r = relacionamento, c = coach; nunca recebidos do cliente.
export function visibleRelationshipSql() {
  return Prisma.sql`c.enabled AND r.status = 'active' AND (
    (EXISTS (SELECT 1 FROM "GarminConnection" gc WHERE gc."coachId"=r."coachId" AND gc."athleteId"=r."athleteId" AND gc.provider='garmin_business' AND gc.status='connected' AND NOT gc."isSynthetic") AND EXISTS (SELECT 1 FROM "Invitation" i WHERE i."coachId"=r."coachId" AND i."athleteId"=r."athleteId" AND i.purpose='email-accompaniment-v1' AND i."revokedAt" IS NULL AND i."consumedAt" IS NOT NULL)) OR (c.issuer = 'urn:balducore:local' AND EXISTS (SELECT 1 FROM "PersonalDataAccess" pa WHERE pa."coachId"=r."coachId" AND pa."athleteId"=r."athleteId" AND pa."withdrawnAt" IS NULL AND pa."confirmationHash"=${PERSONAL_CONFIRMATION_HASH} AND pa."confirmationVersion"=${PERSONAL_CONFIRMATION_VERSION}))
    OR (NOT EXISTS (SELECT 1 FROM "ConsentEvidence" ce WHERE ce."coachId" = r."coachId" AND ce."athleteId" = r."athleteId" AND ce."documentId" IN (${Prisma.join(DEMO_DOCUMENTS.map((doc) => doc.id))}) AND ce.decision = 'withdrawn')
    AND (SELECT COUNT(DISTINCT ce."documentId") FROM "ConsentEvidence" ce WHERE ce."coachId" = r."coachId" AND ce."athleteId" = r."athleteId" AND ce."documentId" IN (${Prisma.join(DEMO_DOCUMENTS.map((doc) => doc.id))}) AND ce.decision = 'accepted') = ${DEMO_DOCUMENTS.length}))`;
}
