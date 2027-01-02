-- CreateTable
CREATE TABLE "TrainingGroup" (
    "id" TEXT NOT NULL,
    "coachId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "TrainingGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrainingMember" (
    "coachId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "athleteId" TEXT NOT NULL,

    CONSTRAINT "TrainingMember_pkey" PRIMARY KEY ("coachId","groupId","athleteId")
);

-- CreateIndex
CREATE UNIQUE INDEX "TrainingGroup_coachId_id_key" ON "TrainingGroup"("coachId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "TrainingGroup_coachId_name_key" ON "TrainingGroup"("coachId", "name");

-- CreateIndex
CREATE INDEX "TrainingMember_coachId_athleteId_idx" ON "TrainingMember"("coachId", "athleteId");

-- AddForeignKey
ALTER TABLE "TrainingGroup" ADD CONSTRAINT "TrainingGroup_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingMember" ADD CONSTRAINT "TrainingMember_coachId_groupId_fkey" FOREIGN KEY ("coachId", "groupId") REFERENCES "TrainingGroup"("coachId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrainingMember" ADD CONSTRAINT "TrainingMember_coachId_athleteId_fkey" FOREIGN KEY ("coachId", "athleteId") REFERENCES "CoachAthleteRelationship"("coachId", "athleteId") ON DELETE CASCADE ON UPDATE CASCADE;
