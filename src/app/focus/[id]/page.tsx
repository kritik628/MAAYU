import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { FocusRoom } from "./room";

export const metadata = { title: "Focus · Senior" };

export default function FocusPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-bg" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const id = Number((await params).id);
  const it = Number.isInteger(id) ? await db.planItem.findUnique({ where: { id } }) : null;
  if (!it) notFound();
  return (
    <FocusRoom
      item={{ id: it.id, kind: it.kind, title: it.title, url: it.url, detail: it.detail, minutes: it.minutes, status: it.status, focusMin: it.focusMin, carryCount: it.carryCount }}
    />
  );
}
