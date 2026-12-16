-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SheetStep" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sheet" TEXT NOT NULL DEFAULT 'A2Z',
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "planMode" TEXT NOT NULL DEFAULT 'NORMAL'
);
INSERT INTO "new_SheetStep" ("id", "order", "sheet", "slug", "title") SELECT "id", "order", "sheet", "slug", "title" FROM "SheetStep";
DROP TABLE "SheetStep";
ALTER TABLE "new_SheetStep" RENAME TO "SheetStep";
CREATE UNIQUE INDEX "SheetStep_sheet_slug_key" ON "SheetStep"("sheet", "slug");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
