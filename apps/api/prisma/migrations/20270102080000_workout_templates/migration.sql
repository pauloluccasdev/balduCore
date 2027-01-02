CREATE TABLE "WorkoutTemplate" (
  "id" TEXT PRIMARY KEY,
  "coachId" TEXT NOT NULL REFERENCES "Coach"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "nameKey" TEXT NOT NULL,
  "sport" TEXT NOT NULL,
  "structure" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "WorkoutTemplate_coachId_nameKey_key" ON "WorkoutTemplate"("coachId", "nameKey");
CREATE INDEX "WorkoutTemplate_coachId_updatedAt_idx" ON "WorkoutTemplate"("coachId", "updatedAt");
