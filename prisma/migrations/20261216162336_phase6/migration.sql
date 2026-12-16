-- AlterTable
ALTER TABLE "TargetCompany" ADD COLUMN "checklistJson" TEXT;
ALTER TABLE "TargetCompany" ADD COLUMN "interviewAt" DATETIME;
ALTER TABLE "TargetCompany" ADD COLUMN "myNotes" TEXT;
ALTER TABLE "TargetCompany" ADD COLUMN "oaAt" DATETIME;
ALTER TABLE "TargetCompany" ADD COLUMN "researchedAt" DATETIME;
ALTER TABLE "TargetCompany" ADD COLUMN "role" TEXT;
ALTER TABLE "TargetCompany" ADD COLUMN "sourcesJson" TEXT;

-- CreateTable
CREATE TABLE "MockInterview" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'AI',
    "companyId" INTEGER,
    "setupJson" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "model" TEXT,
    "scorecardJson" TEXT,
    "overall" REAL,
    "interviewer" TEXT,
    "notes" TEXT,
    CONSTRAINT "MockInterview_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "TargetCompany" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MockMessage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "mockId" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "apiJson" TEXT,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "provider" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MockMessage_mockId_fkey" FOREIGN KEY ("mockId") REFERENCES "MockInterview" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FollowUp" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "mockId" INTEGER,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "minutes" INTEGER NOT NULL DEFAULT 45,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneAt" DATETIME,
    CONSTRAINT "FollowUp_mockId_fkey" FOREIGN KEY ("mockId") REFERENCES "MockInterview" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StarStory" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "situation" TEXT NOT NULL DEFAULT '',
    "task" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL DEFAULT '',
    "result" TEXT NOT NULL DEFAULT '',
    "principles" TEXT NOT NULL DEFAULT '[]',
    "updatedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "HrAnswer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "key" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ResumeVersion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "text" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkJson" TEXT NOT NULL,
    "reviewJson" TEXT,
    "reviewModel" TEXT
);

-- CreateIndex
CREATE INDEX "MockInterview_startedAt_idx" ON "MockInterview"("startedAt");

-- CreateIndex
CREATE INDEX "MockMessage_mockId_id_idx" ON "MockMessage"("mockId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "HrAnswer_key_key" ON "HrAnswer"("key");
