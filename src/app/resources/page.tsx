import { Suspense } from "react";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { ResourceList, type ResourceView } from "./ResourceList";

export const metadata = { title: "Resources · Senior" };

export default function ResourcesPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-2xl">Resources</h1>
        <p className="text-sm text-muted">
          Links only, no generated content. Every link is checked; the planner attaches these to plan items.
        </p>
      </header>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <List />
      </Suspense>
    </div>
  );
}

async function List() {
  await connection();
  const rows = await db.resource.findMany({ orderBy: [{ topic: "asc" }, { title: "asc" }] });
  const view: ResourceView[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    topic: r.topic,
    kind: r.kind,
    description: r.description,
    origin: r.origin,
    approved: r.approved,
    linkStatus: r.linkStatus,
    httpStatus: r.httpStatus,
    checkNote: r.checkNote,
    lastCheckedAt: r.lastCheckedAt?.toISOString() ?? null,
  }));
  return <ResourceList rows={view} />;
}
