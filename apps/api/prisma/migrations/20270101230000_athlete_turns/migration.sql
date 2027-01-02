CREATE TABLE "AthleteTurn" (
  "id" TEXT PRIMARY KEY,
  "coachId" TEXT NOT NULL,
  "athleteId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "evidence" TEXT[],
  "healthGeneration" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AthleteTurn_coachId_athleteId_fkey" FOREIGN KEY ("coachId", "athleteId")
    REFERENCES "CoachAthleteRelationship"("coachId", "athleteId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AthleteTurn_coachId_athleteId_requestId_key" ON "AthleteTurn"("coachId","athleteId","requestId");
CREATE INDEX "AthleteTurn_coachId_athleteId_createdAt_id_idx" ON "AthleteTurn"("coachId","athleteId","createdAt","id");
