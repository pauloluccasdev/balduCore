CREATE TABLE "CoachNote" (
  "id" TEXT PRIMARY KEY,
  "coachId" TEXT NOT NULL,
  "athleteId" TEXT NOT NULL,
  "activityId" TEXT,
  "text" TEXT NOT NULL,
  "aiGrant" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoachNote_coachId_athleteId_fkey" FOREIGN KEY ("coachId","athleteId")
    REFERENCES "CoachAthleteRelationship"("coachId","athleteId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CoachNote_coachId_athleteId_activityId_fkey" FOREIGN KEY ("coachId","athleteId","activityId")
    REFERENCES "Activity"("coachId","athleteId","id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CoachNote_coachId_athleteId_createdAt_id_idx" ON "CoachNote"("coachId","athleteId","createdAt","id");
ALTER TABLE "AthleteTurn" ADD COLUMN "noteContext" TEXT;
ALTER TABLE "AssistantTurn" ADD COLUMN "noteContext" TEXT;
