"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * Browser notifications 24h and 1h before each contest — only while the app is open in a tab.
 * For reminders when the app is closed, use the calendar (.ics) export: your phone's calendar fires them.
 */
export function ContestReminders({ contests }: { contests: { id: number; name: string; start: string; url: string }[] }) {
  // false on the server and during hydration, then the real value — no mismatch.
  const supported = useSyncExternalStore(noop, () => "Notification" in window, () => false);
  const [asked, setAsked] = useState<NotificationPermission | null>(null);
  const perm: NotificationPermission | "unsupported" = !supported ? "unsupported" : (asked ?? Notification.permission);

  useEffect(() => {
    if (perm !== "granted") return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const fire = (key: string, title: string, body: string, url: string) => {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      const n = new Notification(title, { body });
      n.onclick = () => window.open(url, "_blank");
    };
    for (const c of contests) {
      const start = new Date(c.start).getTime();
      for (const [label, before] of [["24h", 24 * 3600e3], ["1h", 3600e3]] as const) {
        const at = start - before;
        const key = `notified:${c.id}:${label}`;
        const delay = at - Date.now();
        // Inside the window already (e.g. opened the app 30 min before): notify now.
        if (delay <= 0 && Date.now() < start) fire(key, `${c.name} in ${label === "24h" ? "under 24 hours" : "under an hour"}`, "Register if you haven't.", c.url);
        else if (delay > 0 && delay < 2 ** 31 - 1) timers.push(setTimeout(() => fire(key, `${c.name} in ${label}`, "Register if you haven't.", c.url), delay));
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [perm, contests]);

  if (perm === "unsupported") return null;
  if (perm === "granted") return <span className="text-xs text-faint">Browser reminders on (while the app is open)</span>;
  return (
    <button className="btn" onClick={async () => setAsked(await Notification.requestPermission())}>
      Turn on browser reminders
    </button>
  );
}
