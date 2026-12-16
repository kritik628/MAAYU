-- CreateTable
CREATE TABLE "Profile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "name" TEXT NOT NULL,
    "college" TEXT NOT NULL,
    "degree" TEXT NOT NULL,
    "gradYear" INTEGER,
    "placementSeasonStart" DATETIME NOT NULL,
    "primaryGoal" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'C++',
    "dsaLevel" TEXT NOT NULL,
    "leetcodeHandle" TEXT,
    "codeforcesHandle" TEXT,
    "strengths" TEXT NOT NULL DEFAULT '[]',
    "weakTopics" TEXT NOT NULL DEFAULT '[]',
    "biggestProblem" TEXT,
    "notes" TEXT,
    "dailyHoursDefault" REAL NOT NULL DEFAULT 4,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "TargetCompany" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "avgCtcLpa" REAL,
    "tier" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "cgpaCutoff" REAL,
    "eligibility" TEXT,
    "processNotes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NOT_APPLIED',
    "sortOrder" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "Project" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "repoUrl" TEXT,
    "summary" TEXT,
    "stack" TEXT NOT NULL DEFAULT '[]'
);

-- CreateTable
CREATE TABLE "Milestone" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "projectId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "resumeClaim" TEXT NOT NULL,
    "acceptance" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "evidenceCommit" TEXT,
    "evidenceUrl" TEXT,
    "evidenceNote" TEXT,
    "verifiedAt" DATETIME,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Milestone_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InterviewQuestion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "milestoneId" INTEGER,
    "topic" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answerNotes" TEXT,
    "source" TEXT NOT NULL DEFAULT 'SEED',
    "inPool" BOOLEAN NOT NULL DEFAULT true,
    "nextReviewAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InterviewQuestion_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SheetStep" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sheet" TEXT NOT NULL DEFAULT 'A2Z',
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "SheetSubStep" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "stepId" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    CONSTRAINT "SheetSubStep_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "SheetStep" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Problem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "source" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PRACTICE',
    "slug" TEXT NOT NULL,
    "externalId" INTEGER,
    "title" TEXT NOT NULL,
    "stepId" INTEGER,
    "subStepId" INTEGER,
    "order" INTEGER NOT NULL DEFAULT 0,
    "difficulty" TEXT,
    "lcDifficulty" TEXT,
    "estMinutes" INTEGER,
    "isPremium" BOOLEAN NOT NULL DEFAULT false,
    "articleUrl" TEXT,
    "videoUrl" TEXT,
    "tufUrl" TEXT,
    "leetcodeUrl" TEXT,
    "leetcodeSlug" TEXT,
    "otherUrl" TEXT,
    "topicTags" TEXT NOT NULL DEFAULT '[]',
    "patternTags" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Problem_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "SheetStep" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Problem_subStepId_fkey" FOREIGN KEY ("subStepId") REFERENCES "SheetSubStep" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ProblemProgress" (
    "problemId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "status" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "selfRating" TEXT,
    "timeTakenMin" INTEGER,
    "solvedAt" DATETIME,
    "solvedVia" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "hintsUsed" INTEGER NOT NULL DEFAULT 0,
    "revisionCount" INTEGER NOT NULL DEFAULT 0,
    "lastRevisedAt" DATETIME,
    "srStage" INTEGER NOT NULL DEFAULT 0,
    "nextReviewAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ProblemProgress_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RevisionAttempt" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "problemId" INTEGER NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "result" TEXT NOT NULL,
    "approachText" TEXT,
    "approachSeconds" INTEGER,
    "codeSeconds" INTEGER,
    CONSTRAINT "RevisionAttempt_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Note" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "bodyMd" TEXT NOT NULL DEFAULT '',
    "tags" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "NoteImage" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "noteId" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "caption" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoteImage_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Resource" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT,
    "tags" TEXT NOT NULL DEFAULT '[]',
    "origin" TEXT NOT NULL DEFAULT 'SEED',
    "approved" BOOLEAN NOT NULL DEFAULT true,
    "linkStatus" TEXT NOT NULL DEFAULT 'UNCHECKED',
    "httpStatus" INTEGER,
    "checkNote" TEXT,
    "lastCheckedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Roadmap" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "version" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "reason" TEXT NOT NULL,
    "diffJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "RoadmapItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "roadmapId" INTEGER NOT NULL,
    "weekIndex" INTEGER NOT NULL,
    "weekStart" DATETIME NOT NULL,
    "track" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "targetCount" INTEGER,
    "notes" TEXT,
    CONSTRAINT "RoadmapItem_roadmapId_fkey" FOREIGN KEY ("roadmapId") REFERENCES "Roadmap" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CheckIn" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "didYesterday" TEXT,
    "syncedActivity" TEXT NOT NULL DEFAULT '[]',
    "hoursAvailable" REAL NOT NULL,
    "energy" TEXT NOT NULL,
    "blockers" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DailyPlan" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "checkInId" INTEGER,
    "mode" TEXT NOT NULL DEFAULT 'NORMAL',
    "summary" TEXT,
    "explanation" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DailyPlan_checkInId_fkey" FOREIGN KEY ("checkInId") REFERENCES "CheckIn" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PlanItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "planId" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "minutes" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "completedAt" DATETIME,
    "problemId" INTEGER,
    "milestoneId" INTEGER,
    "resourceId" INTEGER,
    "carriedFromId" INTEGER,
    CONSTRAINT "PlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "DailyPlan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PlanItem_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PlanItem_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PlanItem_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Contest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "platform" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT,
    "startTime" DATETIME NOT NULL,
    "durationSec" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "registerUrl" TEXT,
    "registered" BOOLEAN NOT NULL DEFAULT false,
    "participated" BOOLEAN NOT NULL DEFAULT false,
    "virtual" BOOLEAN NOT NULL DEFAULT false,
    "rank" INTEGER,
    "ratingBefore" INTEGER,
    "ratingAfter" INTEGER,
    "solved" INTEGER,
    "totalProblems" INTEGER,
    "analysisJson" TEXT,
    "reviewMd" TEXT
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "platform" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "problemSlug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "verdict" TEXT NOT NULL,
    "language" TEXT,
    "submittedAt" DATETIME NOT NULL,
    "contestId" TEXT
);

-- CreateTable
CREATE TABLE "SyncLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "source" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT,
    "dataJson" TEXT
);

-- CreateTable
CREATE TABLE "_NoteProblems" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,
    CONSTRAINT "_NoteProblems_A_fkey" FOREIGN KEY ("A") REFERENCES "Note" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "_NoteProblems_B_fkey" FOREIGN KEY ("B") REFERENCES "Problem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "TargetCompany_name_key" ON "TargetCompany"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Project_name_key" ON "Project"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Milestone_projectId_key_key" ON "Milestone"("projectId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "SheetStep_sheet_slug_key" ON "SheetStep"("sheet", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "SheetSubStep_stepId_slug_key" ON "SheetSubStep"("stepId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Problem_slug_key" ON "Problem"("slug");

-- CreateIndex
CREATE INDEX "Problem_leetcodeSlug_idx" ON "Problem"("leetcodeSlug");

-- CreateIndex
CREATE INDEX "Problem_stepId_order_idx" ON "Problem"("stepId", "order");

-- CreateIndex
CREATE INDEX "ProblemProgress_nextReviewAt_idx" ON "ProblemProgress"("nextReviewAt");

-- CreateIndex
CREATE UNIQUE INDEX "Resource_url_key" ON "Resource"("url");

-- CreateIndex
CREATE UNIQUE INDEX "Roadmap_version_key" ON "Roadmap"("version");

-- CreateIndex
CREATE UNIQUE INDEX "CheckIn_date_key" ON "CheckIn"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyPlan_date_key" ON "DailyPlan"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyPlan_checkInId_key" ON "DailyPlan"("checkInId");

-- CreateIndex
CREATE INDEX "Contest_startTime_idx" ON "Contest"("startTime");

-- CreateIndex
CREATE UNIQUE INDEX "Contest_platform_externalId_key" ON "Contest"("platform", "externalId");

-- CreateIndex
CREATE INDEX "Submission_submittedAt_idx" ON "Submission"("submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Submission_platform_externalId_key" ON "Submission"("platform", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "_NoteProblems_AB_unique" ON "_NoteProblems"("A", "B");

-- CreateIndex
CREATE INDEX "_NoteProblems_B_index" ON "_NoteProblems"("B");
