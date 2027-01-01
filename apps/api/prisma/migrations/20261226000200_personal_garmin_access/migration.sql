CREATE TABLE "PersonalDataAccess" (
  "coachId" TEXT NOT NULL,
  "athleteId" TEXT NOT NULL,
  "confirmationVersion" TEXT NOT NULL,
  "confirmationHash" TEXT NOT NULL,
  "credentialFingerprint" TEXT NOT NULL,
  "externalOwnerHash" TEXT,
  "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "withdrawnAt" TIMESTAMP(3),
  "nextRequestAt" TIMESTAMP(3),
  CONSTRAINT "PersonalDataAccess_pkey" PRIMARY KEY ("coachId")
);
CREATE UNIQUE INDEX "PersonalDataAccess_athleteId_key" ON "PersonalDataAccess"("athleteId");
CREATE UNIQUE INDEX "PersonalDataAccess_coachId_athleteId_key" ON "PersonalDataAccess"("coachId", "athleteId");
ALTER TABLE "PersonalDataAccess" ADD CONSTRAINT "PersonalDataAccess_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PersonalDataAccess" ADD CONSTRAINT "PersonalDataAccess_coachId_athleteId_fkey" FOREIGN KEY ("coachId", "athleteId") REFERENCES "CoachAthleteRelationship"("coachId", "athleteId") ON DELETE RESTRICT ON UPDATE CASCADE;
