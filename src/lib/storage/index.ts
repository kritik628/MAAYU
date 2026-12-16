/**
 * File storage behind one small interface, so local disk (dev) can be swapped for cloud
 * storage (S3 / R2 / Vercel Blob) later without touching the notebook code.
 *
 * Keys are opaque, generated here: "<folder>/<uuid>.<ext>". Callers never build paths.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export interface StoredFile {
  body: Buffer;
  mimeType: string;
}

export interface FileStorage {
  put(folder: string, body: Buffer, mimeType: string): Promise<string>;
  get(key: string): Promise<StoredFile | null>;
  delete(key: string): Promise<void>;
}

export const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const EXT_TO_MIME = Object.fromEntries(Object.entries(IMAGE_TYPES).map(([m, e]) => [e, m]));

/** Only keys this module could have generated are accepted, so a key can never point outside the store. */
const KEY_RE = /^[a-z]{1,20}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp|gif)$/;
export function isValidKey(key: string): boolean {
  return KEY_RE.test(key);
}

/** Check the file's first bytes, not just the declared type. */
export function sniffImage(buf: Buffer): string | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf.length >= 6 && (buf.toString("ascii", 0, 6) === "GIF87a" || buf.toString("ascii", 0, 6) === "GIF89a")) return "image/gif";
  return null;
}

export class LocalFileStorage implements FileStorage {
  constructor(private root: string) {}

  private file(key: string): string {
    if (!isValidKey(key)) throw new Error("Invalid storage key");
    return path.join(/*turbopackIgnore: true*/ this.root, ...key.split("/"));
  }

  async put(folder: string, body: Buffer, mimeType: string): Promise<string> {
    const ext = IMAGE_TYPES[mimeType];
    if (!ext) throw new Error(`Unsupported file type: ${mimeType}`);
    const key = `${folder}/${randomUUID()}.${ext}`;
    const p = this.file(key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
    return key;
  }

  async get(key: string): Promise<StoredFile | null> {
    if (!isValidKey(key)) return null;
    try {
      const body = await readFile(this.file(key));
      return { body, mimeType: EXT_TO_MIME[key.split(".").pop()!] };
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    if (!isValidKey(key)) return;
    await rm(this.file(key), { force: true });
  }
}

let storage: FileStorage | null = null;
/** Swap point: return a cloud implementation here when deploying. */
export function getStorage(): FileStorage {
  storage ??= new LocalFileStorage(
    process.env.UPLOAD_DIR ? path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR) : path.join(process.cwd(), "uploads"),
  );
  return storage;
}

/** URL the app serves a stored file from. */
export const fileUrl = (key: string) => `/api/files/${key}`;
