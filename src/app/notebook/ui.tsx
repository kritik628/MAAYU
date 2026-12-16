"use client";

import { useState, useTransition } from "react";
import { deleteNote, markReviewed } from "./actions";

export function MarkReviewed({ noteId, compact }: { noteId: number; compact?: boolean }) {
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={done || pending}
      className={compact ? `text-xs ${done ? "text-accent" : "text-muted hover:text-ink"}` : `btn text-sm ${done ? "tick" : ""}`}
      onClick={() => start(async () => (await markReviewed(noteId), setDone(true)))}
    >
      {done ? "✓ re-read" : compact ? "mark re-read" : "Mark re-read"}
    </button>
  );
}

export function DeleteNote({ noteId, title }: { noteId: number; title: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="text-sm text-faint hover:text-bad"
      onClick={() => confirm(`Delete "${title}" and its pictures permanently? This can't be undone.`) && start(() => deleteNote(noteId))}
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
