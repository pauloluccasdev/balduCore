CREATE TABLE "AssistantTurn" (
    "id" TEXT PRIMARY KEY,
    "coachId" TEXT NOT NULL,
    "athleteId" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "dataHash" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssistantTurn_coachId_athleteId_activityId_fkey"
      FOREIGN KEY ("coachId", "athleteId", "activityId")
      REFERENCES "Activity"("coachId", "athleteId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AssistantTurn_activityId_requestId_key" ON "AssistantTurn"("activityId","requestId");
CREATE INDEX "AssistantTurn_coachId_athleteId_createdAt_id_idx" ON "AssistantTurn"("coachId","athleteId","createdAt","id");
CREATE INDEX "AssistantTurn_activityId_createdAt_id_idx" ON "AssistantTurn"("activityId","createdAt","id");
