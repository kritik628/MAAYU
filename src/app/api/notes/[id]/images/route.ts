import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { fileUrl, getStorage, MAX_IMAGE_BYTES, sniffImage } from "@/lib/storage";

/** Upload one image to a note. multipart/form-data: image (file), caption (optional). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Same-origin only: this app has no login, so refuse cross-site form posts.
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) return Response.json({ error: "Cross-origin upload refused" }, { status: 403 });

  const noteId = Number((await params).id);
  if (!Number.isInteger(noteId) || !(await db.note.findUnique({ where: { id: noteId }, select: { id: true } })))
    return Response.json({ error: "Note not found" }, { status: 404 });

  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File)) return Response.json({ error: "No image attached" }, { status: 400 });
  if (file.size > MAX_IMAGE_BYTES) return Response.json({ error: "Image is over 8 MB" }, { status: 413 });
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffImage(buf);
  if (!mime) return Response.json({ error: "Only PNG, JPEG, WebP or GIF images" }, { status: 415 });
  const caption = String(form.get("caption") ?? "").trim().slice(0, 200) || null;

  const key = await getStorage().put("notes", buf, mime);
  const img = await db.noteImage.create({ data: { noteId, storageKey: key, mimeType: mime, caption } });
  revalidatePath(`/notebook/${noteId}`);
  return Response.json({ id: img.id, url: fileUrl(key), caption });
}
