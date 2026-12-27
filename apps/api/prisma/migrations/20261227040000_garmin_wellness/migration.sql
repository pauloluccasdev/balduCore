CREATE TABLE "WellnessSummary" (
 "coachId" TEXT NOT NULL, "athleteId" TEXT NOT NULL, "generation" INTEGER NOT NULL,
 "day" TEXT NOT NULL, "kind" TEXT NOT NULL, "steps" INTEGER, "sleepSeconds" INTEGER,
 "sleepScore" INTEGER, "receivedAt" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("coachId","athleteId","generation","day","kind"),
 FOREIGN KEY ("coachId","athleteId") REFERENCES "CoachAthleteRelationship"("coachId","athleteId") ON DELETE RESTRICT ON UPDATE CASCADE
);
