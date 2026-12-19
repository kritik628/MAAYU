/**
 * Daily backups of everything that's yours: the database (a consistent snapshot via
 * SQLite's VACUUM INTO, safe while the app is running) and notebook pictures.
 * Point BACKUP_DIR at a Google Drive / OneDrive folder and they also live in the cloud.
 */
import { cp, mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";

export const KEEP_DAYS = 14;

/** Today's date in IST, e.g. 2026-12-17. */
export const todayIst = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

export function backupDir(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.BACKUP_DIR || path.join(process.cwd(), "backups"));
}

export function backupName(ymd: string): string {
  return `jaanu-${ymd}`;
}

/** Oldest first beyond `keep`: what to delete. Only touches names this module makes. */
export function toPrune(names: string[], keep = KEEP_DAYS): string[] {
  const ours = names.filter((n) => /^(jaanu|maayu)-\d{4}-\d{2}-\d{2}$/.test(n)).sort((a, b) => a.slice(-10).localeCompare(b.slice(-10)));
  return ours.slice(0, Math.max(0, ours.length - keep));
}

const exists = (p: string) => stat(p).then(() => true, () => false);

export async function backupNow(db: PrismaClient, ymd: string, opts: { force?: boolean } = {}): Promise<{ dir: string; skipped: boolean }> {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Backups support the SQLite database only.");
  const root = backupDir();
  const dir = path.join(root, backupName(ymd));
  if (!opts.force && (await exists(path.join(dir, "senior.db")))) return { dir, skipped: true };
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const file = path.join(dir, "senior.db").replace(/'/g, "''");
  await db.$executeRawUnsafe(`VACUUM INTO '${file}'`);

  const uploads = process.env.UPLOAD_DIR ? path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR) : path.join(process.cwd(), "uploads");
  if (await exists(uploads)) await cp(uploads, path.join(dir, "uploads"), { recursive: true });

  for (const old of toPrune(await readdir(root))) await rm(path.join(root, old), { recursive: true, force: true });
  return { dir, skipped: false };
}
