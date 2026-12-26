CREATE TABLE "LocalCredential" (
    "coachId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LocalCredential_pkey" PRIMARY KEY ("coachId")
);
CREATE UNIQUE INDEX "LocalCredential_email_key" ON "LocalCredential"("email");
ALTER TABLE "LocalCredential" ADD CONSTRAINT "LocalCredential_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("id") ON DELETE CASCADE ON UPDATE CASCADE;
