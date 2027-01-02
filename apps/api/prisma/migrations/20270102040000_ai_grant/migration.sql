ALTER TABLE "Invitation" ADD COLUMN "aiGrant" TEXT;
ALTER TABLE "AssistantTurn" ADD COLUMN "aiGrant" TEXT, ADD COLUMN "healthGeneration" INTEGER;
ALTER TABLE "AthleteTurn" ADD COLUMN "aiGrant" TEXT;
