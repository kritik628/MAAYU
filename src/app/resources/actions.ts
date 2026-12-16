"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { RESOURCE_KINDS, RESOURCE_TOPICS } from "@/lib/enums";
import { checkLink, checkLinks } from "@/lib/links/check";

const schema = z.object({
  title: z.string().trim().min(2).max(200),
  url: z.string().trim().url(),
  topic: z.enum(RESOURCE_TOPICS),
  kind: z.enum(RESOURCE_KINDS),
  description: z.string().trim().max(500).optional(),
});

function read(form: FormData) {
  return schema.safeParse({
    title: form.get("title"),
    url: form.get("url"),
    topic: form.get("topic"),
    kind: form.get("kind"),
    description: (form.get("description") as string) || undefined,
  });
}

const err = (e: z.ZodError) => ({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });

export async function saveResource(_: unknown, form: FormData) {
  const parsed = read(form);
  if (!parsed.success) return err(parsed.error);
  const id = Number(form.get("id")) || null;
  const c = await checkLink(parsed.data.url);
  const check = { linkStatus: c.status, httpStatus: c.httpStatus, checkNote: c.note, lastCheckedAt: new Date() };
  try {
    if (id) await db.resource.update({ where: { id }, data: { ...parsed.data, ...check } });
    else await db.resource.create({ data: { ...parsed.data, ...check, origin: "USER" } });
  } catch {
    return { error: "That URL is already in the registry." };
  }
  revalidatePath("/resources");
  return { ok: true, status: c.status };
}

export async function deleteResource(id: number) {
  await db.resource.delete({ where: { id } });
  revalidatePath("/resources");
}

export async function setApproved(id: number, approved: boolean) {
  if (approved) await db.resource.update({ where: { id }, data: { approved: true } });
  else await db.resource.delete({ where: { id } });
  revalidatePath("/resources");
}

export async function recheckAll() {
  const all = await db.resource.findMany({ select: { id: true, url: true } });
  const res = await checkLinks(all.map((r) => r.url));
  await db.$transaction(
    all.map((r, i) =>
      db.resource.update({
        where: { id: r.id },
        data: { linkStatus: res[i].status, httpStatus: res[i].httpStatus, checkNote: res[i].note, lastCheckedAt: new Date() },
      }),
    ),
  );
  revalidatePath("/resources");
}
