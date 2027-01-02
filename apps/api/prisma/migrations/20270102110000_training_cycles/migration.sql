CREATE TABLE "TrainingCycle" (
    "id" TEXT PRIMARY KEY,
    "coachId" TEXT NOT NULL,
    "athleteId" TEXT NOT NULL,
    "sport" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "start" DATE NOT NULL,
    "targets" INTEGER[] NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "TrainingCycle_coachId_athleteId_fkey" FOREIGN KEY ("coachId", "athleteId")
      REFERENCES "CoachAthleteRelationship"("coachId", "athleteId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TrainingCycle_coachId_athleteId_sport_start_key"
 ON "TrainingCycle"("coachId", "athleteId", "sport", "start");
