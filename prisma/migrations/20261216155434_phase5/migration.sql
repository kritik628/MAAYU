-- CreateTable
CREATE TABLE "ChatThread" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL DEFAULT 'New chat',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "threadId" INTEGER NOT NULL,
    "role" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "apiJson" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "citationsJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChatMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "ChatThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "QuizItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subject" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "optionsJson" TEXT,
    "answer" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'AI',
    "milestoneId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "timesAsked" INTEGER NOT NULL DEFAULT 0,
    "timesWrong" INTEGER NOT NULL DEFAULT 0,
    "lastResult" TEXT,
    "srStage" INTEGER NOT NULL DEFAULT 0,
    "nextReviewAt" DATETIME
);

-- CreateTable
CREATE TABLE "QuizAttempt" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "subject" TEXT NOT NULL,
    "itemIds" TEXT NOT NULL,
    "answersJson" TEXT,
    "gradingJson" TEXT,
    "score" REAL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME
);

-- CreateTable
CREATE TABLE "OaSim" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "problemIds" TEXT NOT NULL,
    "sectionsJson" TEXT NOT NULL,
    "answersJson" TEXT,
    "resultsJson" TEXT,
    "score" REAL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_StepTest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL DEFAULT 'STEP',
    "stepId" INTEGER,
    "problemIds" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "resultsJson" TEXT,
    "score" REAL,
    CONSTRAINT "StepTest_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "SheetStep" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_StepTest" ("finishedAt", "id", "minutes", "problemIds", "resultsJson", "score", "startedAt", "stepId") SELECT "finishedAt", "id", "minutes", "problemIds", "resultsJson", "score", "startedAt", "stepId" FROM "StepTest";
DROP TABLE "StepTest";
ALTER TABLE "new_StepTest" RENAME TO "StepTest";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ChatMessage_threadId_id_idx" ON "ChatMessage"("threadId", "id");

-- CreateIndex
CREATE INDEX "QuizItem_subject_idx" ON "QuizItem"("subject");

-- CreateIndex
CREATE INDEX "QuizItem_nextReviewAt_idx" ON "QuizItem"("nextReviewAt");
