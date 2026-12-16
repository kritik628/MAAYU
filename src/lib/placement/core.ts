/** Placement process: eligibility, day-before checklists, resume check. Pure. */

export const STATUSES = ["NOT_APPLIED", "APPLIED", "OA", "INTERVIEW", "OFFER", "REJECTED"] as const;
export const STATUS_LABEL: Record<string, string> = {
  NOT_APPLIED: "Not applied",
  APPLIED: "Applied",
  OA: "OA",
  INTERVIEW: "Interviews",
  OFFER: "Offer",
  REJECTED: "Rejected",
};

export type Eligibility = "ELIGIBLE" | "BORDERLINE" | "NOT_ELIGIBLE" | "UNKNOWN";

export function eligibility(cgpa: number | null, cutoff: number | null): Eligibility {
  if (cgpa == null || cutoff == null) return "UNKNOWN";
  if (cgpa >= cutoff + 0.25) return "ELIGIBLE";
  if (cgpa >= cutoff) return "BORDERLINE";
  return "NOT_ELIGIBLE";
}

// ───────── day-before checklist ─────────

export interface CheckItem {
  key: string;
  text: string;
  href?: string;
}

/** What to do the day before an OA or interview. Deterministic; tailored by tier and what's unprepared. */
export function dayBeforeChecklist(input: {
  event: "OA" | "INTERVIEW";
  company: string;
  tier: string;
  companyId: number;
  researched: boolean;
  unverifiedClaims: number;
  storiesMissing: number;
  hrUnanswered: number;
  weakTopics: string[];
}): CheckItem[] {
  const amazon = /amazon/i.test(input.company);
  const items: CheckItem[] = [];
  const add = (key: string, text: string, href?: string) => items.push({ key, text, href });

  add("time", "Confirm the date, time, platform and link in the mail / placement-cell group. Note the reporting time.");
  if (!input.researched) add("research", `Research ${input.company}'s recent ${input.event === "OA" ? "OA" : "interview"} pattern (one click with Senior).`, `/placement/${input.companyId}`);
  else add("pattern", `Re-read ${input.company}'s process notes and past questions.`, `/placement/${input.companyId}`);

  if (input.event === "OA") {
    add("setup", "Laptop charged + charger, stable internet with a phone hotspot as backup, webcam works, a quiet room booked.");
    add("template", "Your language set up: fast I/O, a template you can type from memory, comfort with the platform's editor (HackerRank / CodeSignal / Mettl).");
    add("warmup", "Warm up with 2 medium problems you've solved before. No new hard problems tonight.", "/revise");
    if (amazon) add("workstyle", "Work-style assessment: answer consistently and customer-first; don't overthink. Re-read the Leadership Principles once.", "/placement/stories");
    if (input.tier === "FINTECH") add("csmcq", "Quick pass over CS MCQ basics (OS scheduling, DBMS normalisation/joins, networking layers) and aptitude shortcuts.", "/tests");
    add("strategy", "Plan: read every question first, take the one you're surest of, write brute force before optimising, watch the clock.");
  } else {
    add("resume", "Re-read your resume line by line: for every claim, can you explain how, why, and the numbers?", "/placement/resume");
    if (input.unverifiedClaims > 0) add("claims", `${input.unverifiedClaims} claim${input.unverifiedClaims > 1 ? "s" : ""} on your resume ${input.unverifiedClaims > 1 ? "aren't" : "isn't"} verified yet. Be ready to say honestly what's built and what's in progress.`, "/barberbook");
    add("project", "Do a 2-minute BarberBook walkthrough out loud: problem, architecture, your hardest bug, what you'd do next.", "/mocks");
    if (amazon || input.tier === "AMAZON") add("lp", `Rehearse STAR stories${input.storiesMissing ? `: ${input.storiesMissing} core Leadership Principle${input.storiesMissing > 1 ? "s have" : " has"} no story yet` : ""}.`, "/placement/stories");
    else add("stories", "Have 3 stories ready: a challenge, a conflict, a failure.", "/placement/stories");
    if (input.weakTopics.length) add("weak", `Skim your notes on weak topics: ${input.weakTopics.slice(0, 3).join(", ")}.`, "/notebook");
    add("cs", "One pass over OOPs pillars, DBMS (ACID, indexing, joins), OS (process vs thread, deadlock), CN (TCP/UDP, what happens on typing a URL).");
    add("hr", input.hrUnanswered ? `Write answers for the ${input.hrUnanswered} HR questions you haven't prepared.` : "Read your HR answers once, out loud.", "/placement/hr");
    add("questions", "Two questions to ask the interviewer (team, onboarding, what success looks like).");
    add("logistics", "Camera, mic and lighting tested (or formals ironed and route planned), ID card and resume copies ready.");
  }
  add("sleep", "Stop by 11 pm and sleep. A rested brain beats one more problem.");
  return items;
}

// ───────── resume check ─────────

const STOP = new Set(
  "the and for with via using from into per your this that are was were has have had our across on of to in a an by as at or is it its be".split(" "),
);
const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9.+#%]+/g, " ")
    .split(" ")
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t.length >= 3 && !STOP.has(t));

/** Distinctive phrases per known milestone; any one appearing means the claim is on the resume. */
const SIGNATURES: Record<string, RegExp[]> = {
  "react-frontend": [/react/i],
  "backend-postgres": [/express/i, /postgres/i, /prisma/i],
  "multitenant-rbac": [/multi[- ]?tenan/i, /rbac/i, /role[- ]based/i, /\b4 roles\b/i, /data isolation/i],
  "booking-concurrency": [/concurren/i, /exclusion constraint/i, /\b409\b/, /simultaneous/i, /double[- ]booking/i],
  "realtime-slots": [/socket\.?io/i, /real[- ]?time/i, /websocket/i],
  razorpay: [/razorpay/i, /webhook/i, /payment/i],
  "tests-coverage": [/jest/i, /supertest/i, /playwright/i, /coverage/i, /\d+\+? (automated )?tests/i],
  "docker-ci": [/docker/i, /github actions/i, /\bci\b/i],
};

export interface ClaimCheck {
  key: string;
  milestone: string;
  claim: string;
  status: string;
  onResume: boolean;
  line: string | null;
  level: "ok" | "info" | "warn" | "bad";
  message: string;
}

export interface ResumeCheck {
  claims: ClaimCheck[];
  lints: { level: "info" | "warn"; message: string }[];
  words: number;
}

export function checkResume(
  text: string,
  milestones: { key: string; title: string; resumeClaim: string; status: string }[],
  daysLeft: number,
): ResumeCheck {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const words = text.split(/\s+/).filter(Boolean).length;
  const close = daysLeft <= 30;

  const claims = milestones.map((m): ClaimCheck => {
    const sig = SIGNATURES[m.key];
    const ct = new Set(tokens(m.resumeClaim));
    let best: { line: string; score: number } | null = null;
    for (const l of lines) {
      const hitSig = sig?.some((r) => r.test(l)) ?? false;
      const lt = new Set(tokens(l));
      const overlap = ct.size ? [...ct].filter((t) => lt.has(t)).length / ct.size : 0;
      const score = (hitSig ? 0.6 : 0) + overlap;
      if (score >= 0.5 && (!best || score > best.score)) best = { line: l, score };
    }
    const onResume = !!best;
    const base = { key: m.key, milestone: m.title, claim: m.resumeClaim, status: m.status, onResume, line: best?.line ?? null };
    if (!onResume) {
      return m.status === "VERIFIED"
        ? { ...base, level: "info", message: "Verified, but not on your resume yet. Add it." }
        : { ...base, level: "ok", message: "Not on your resume (fine until it's verified)." };
    }
    switch (m.status) {
      case "VERIFIED":
        return { ...base, level: "ok", message: "On your resume and verified with evidence." };
      case "DONE":
        return { ...base, level: close ? "bad" : "warn", message: "Built but not verified: attach the evidence (commit, test output, measurement) before you defend it in an interview." };
      case "IN_PROGRESS":
        return { ...base, level: close ? "bad" : "warn", message: close ? "Still in progress and placement season is close: finish and verify it this week, or reword it as in progress." : "On your resume but still in progress. Verify it before the season." };
      default:
        return { ...base, level: "bad", message: close ? "Not started, and it's on your resume with placements weeks away. Remove it or reword it honestly now." : "Not started yet but already on your resume. An interviewer will ask for details you can't give yet." };
    }
  });

  const lints: ResumeCheck["lints"] = [];
  if (words > 750) lints.push({ level: "warn", message: `${words} words: likely over one page. Campus resumes should be one page.` });
  if (words < 150) lints.push({ level: "info", message: "Looks short: did the whole resume paste in?" });
  if (!/github\.com/i.test(text)) lints.push({ level: "warn", message: "No GitHub link. Add it next to BarberBook so interviewers can see the code." });
  if (!/linkedin/i.test(text)) lints.push({ level: "info", message: "No LinkedIn link." });
  if (!/(cgpa|gpa)/i.test(text)) lints.push({ level: "info", message: "No CGPA: most campus resumes show it under education." });
  if (!/(leetcode|codeforces|codechef)/i.test(text)) lints.push({ level: "info", message: "No coding profile (LeetCode/Codeforces) mentioned; add your rating once it's decent." });
  const bullets = lines.filter((l) => /^[•\-*▪●]/.test(l));
  const withNumbers = bullets.filter((l) => /\d/.test(l)).length;
  if (bullets.length >= 4 && withNumbers / bullets.length < 0.3) lints.push({ level: "info", message: `Only ${withNumbers} of ${bullets.length} bullets have a number. Quantify impact where it's real and measured.` });
  const weak = lines.filter((l) => /\b(worked on|helped with|responsible for|various|etc\.?)\b/i.test(l));
  if (weak.length) lints.push({ level: "info", message: `Weak phrasing in ${weak.length} line${weak.length > 1 ? "s" : ""} ("worked on", "responsible for", "etc."). Start bullets with a strong verb: built, designed, reduced.` });
  return { claims, lints, words };
}
