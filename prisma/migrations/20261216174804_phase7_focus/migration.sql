-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PlanItem" (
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
    "carryCount" INTEGER NOT NULL DEFAULT 0,
    "detail" TEXT,
    "section" TEXT NOT NULL DEFAULT 'MAIN',
    "upsolveId" INTEGER,
    "contestId" INTEGER,
    "taskId" INTEGER,
    "topic" TEXT,
    "focusMin" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "PlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "DailyPlan" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PlanItem_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PlanItem_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "Milestone" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PlanItem_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_PlanItem" ("carriedFromId", "carryCount", "completedAt", "contestId", "detail", "id", "kind", "milestoneId", "minutes", "order", "planId", "problemId", "resourceId", "section", "status", "taskId", "title", "topic", "upsolveId", "url") SELECT "carriedFromId", "carryCount", "completedAt", "contestId", "detail", "id", "kind", "milestoneId", "minutes", "order", "planId", "problemId", "resourceId", "section", "status", "taskId", "title", "topic", "upsolveId", "url" FROM "PlanItem";
DROP TABLE "PlanItem";
ALTER TABLE "new_PlanItem" RENAME TO "PlanItem";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
