-- AlterTable
ALTER TABLE "Contest" ADD COLUMN "analyzedAt" DATETIME;

-- CreateTable
CREATE TABLE "LcQuestion" (
    "slug" TEXT NOT NULL PRIMARY KEY,
    "frontendId" TEXT,
    "title" TEXT NOT NULL,
    "difficulty" TEXT,
    "tags" TEXT NOT NULL DEFAULT '[]',
    "isPaidOnly" BOOLEAN NOT NULL DEFAULT false,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ActivityDay" (
    "date" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "submissions" INTEGER NOT NULL,

    PRIMARY KEY ("date", "platform")
);

-- CreateTable
CREATE TABLE "Upsolve" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "contestId" INTEGER NOT NULL,
    "problemKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "editorialUrl" TEXT,
    "topics" TEXT NOT NULL DEFAULT '[]',
    "difficulty" TEXT,
    "scheduledFor" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "doneAt" DATETIME,
    CONSTRAINT "Upsolve_contestId_fkey" FOREIGN KEY ("contestId") REFERENCES "Contest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StepTest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stepId" INTEGER NOT NULL,
    "problemIds" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "resultsJson" TEXT,
    "score" REAL,
    CONSTRAINT "StepTest_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "SheetStep" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AiReview" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "refId" TEXT,
    "model" TEXT NOT NULL,
    "inputJson" TEXT NOT NULL,
    "outputJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Upsolve_contestId_problemKey_key" ON "Upsolve"("contestId", "problemKey");

-- CreateIndex
CREATE INDEX "AiReview_kind_createdAt_idx" ON "AiReview"("kind", "createdAt");
