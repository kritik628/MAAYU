/** Minimal iCalendar (RFC 5545) builder for contest reminders (24h and 1h alarms). */

export interface IcsEvent {
  uid: string;
  title: string;
  start: Date;
  durationSec: number;
  url: string;
  description?: string;
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

export function buildIcs(events: IcsEvent[], now = new Date()): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Senior//Contests//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Contests (Senior)"];
  for (const e of events) {
    const end = new Date(e.start.getTime() + e.durationSec * 1000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}@senior`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(e.start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${esc(e.title)}`,
      `URL:${e.url}`,
      `DESCRIPTION:${esc(e.description ?? `Register: ${e.url}`)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(`${e.title} in 24 hours`)}`,
      "TRIGGER:-PT24H",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(`${e.title} in 1 hour`)}`,
      "TRIGGER:-PT1H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
