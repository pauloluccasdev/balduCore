CREATE TABLE "TrainingPublication" (
  "id" TEXT PRIMARY KEY,
  "coachId" TEXT NOT NULL,
  "athleteId" TEXT NOT NULL,
  "generation" INTEGER NOT NULL,
  "prescription" JSONB NOT NULL,
  "status" TEXT NOT NULL,
  "workoutId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("coachId", "athleteId") REFERENCES "CoachAthleteRelationship"("coachId", "athleteId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "TrainingPublication_coachId_athleteId_createdAt_idx" ON "TrainingPublication"("coachId","athleteId","createdAt");
