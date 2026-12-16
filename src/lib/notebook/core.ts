/** Notebook logic: pure, tested. */

export const CS_TOPICS: Record<string, string> = { OOPS: "OOPs", DBMS: "DBMS", OS: "OS", CN: "Computer Networks", SQL: "SQL", LLD: "LLD" };
export const OTHER_TOPICS = ["BarberBook", "Amazon / LP", "Other"];

/** Tags: lowercase, a-z0-9 and dashes, max 12 per note. */
export function normalizeTags(input: string | string[]): string[] {
  const raw = Array.isArray(input) ? input : input.split(/[,\s]+/);
  const out = new Set<string>();
  for (const t of raw) {
    const v = t
      .trim()
      .replace(/^#/, "")
      .toLowerCase()
      .replace(/[^a-z0-9+-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (v && v.length <= 30) out.add(v);
  }
  return [...out].slice(0, 12);
}

export interface Query {
  terms: string[];
  tags: string[];
}

/** "binary search #template lower bound" → terms [binary, search, lower, bound], tags [template]. Quotes keep phrases. */
export function parseQuery(q: string): Query {
  const terms: string[] = [];
  const tags: string[] = [];
  for (const m of q.toLowerCase().matchAll(/"([^"]+)"|(\S+)/g)) {
    const tok = (m[1] ?? m[2]).trim();
    if (!tok) continue;
    if (tok.startsWith("#") && tok.length > 1) tags.push(...normalizeTags(tok));
    else terms.push(tok);
  }
  return { terms: [...new Set(terms)], tags: [...new Set(tags)] };
}

export interface Searchable {
  title: string;
  topic: string;
  bodyMd: string;
  tags: string[];
  problemTitles?: string[];
}

const count = (hay: string, needle: string) => {
  let n = 0;
  for (let i = hay.indexOf(needle); i !== -1 && n < 5; i = hay.indexOf(needle, i + needle.length)) n++;
  return n;
};

/** Every term must match somewhere (AND); every #tag must be on the note. null = no match. */
export function scoreNote(n: Searchable, q: Query): number | null {
  if (q.tags.some((t) => !n.tags.includes(t))) return null;
  if (!q.terms.length) return 0;
  const title = n.title.toLowerCase();
  const topic = n.topic.toLowerCase();
  const body = n.bodyMd.toLowerCase();
  const probs = (n.problemTitles ?? []).join(" \n ").toLowerCase();
  let score = 0;
  for (const t of q.terms) {
    const s = (title.includes(t) ? 6 : 0) + (n.tags.some((x) => x.includes(t)) ? 4 : 0) + (topic.includes(t) ? 3 : 0) + (probs.includes(t) ? 2 : 0) + count(body, t);
    if (s === 0) return null;
    score += s;
  }
  return score;
}

/** A short plain-text excerpt around the first matching term. */
export function snippet(bodyMd: string, terms: string[], len = 160): string {
  const plain = bodyMd
    .replace(/```[\s\S]*?```/g, " [code] ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " [image] ")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s*)?/gm, "")
    .replace(/[#>*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const lower = plain.toLowerCase();
  const at = terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const start = Math.max(0, at - Math.floor(len / 3));
  const out = plain.slice(start, start + len);
  return (start > 0 ? "…" : "") + out + (start + len < plain.length ? "…" : "");
}

export interface PlanItemLike {
  kind: string;
  topic: string | null;
  problemId: number | null;
  stepTitle?: string | null;
}

/** Notebook topics that today's plan touches (A2Z step of each problem, CS subject, BarberBook). */
export function planTopics(items: PlanItemLike[]): string[] {
  const out = new Set<string>();
  for (const it of items) {
    if (it.stepTitle) out.add(it.stepTitle);
    if (it.kind === "CS" && it.topic?.startsWith("CS:")) {
      const subj = it.topic.split(":")[1];
      out.add(CS_TOPICS[subj] ?? subj);
    }
    if (it.kind === "PROJECT") out.add("BarberBook");
  }
  return [...out];
}

const DAY = 86400000;
/** Revise-mode order: never re-read first, then the longest since last review. */
export function reviseOrder<T extends { lastReviewedAt: Date | null; createdAt: Date }>(notes: T[], now: number): T[] {
  const age = (n: T) => (n.lastReviewedAt ? (now - n.lastReviewedAt.getTime()) / DAY : Number.POSITIVE_INFINITY);
  return [...notes].sort((a, b) => age(b) - age(a) || a.createdAt.getTime() - b.createdAt.getTime());
}

/** Starter structure for a new pattern note. */
export function noteTemplate(problemTitle?: string): string {
  return `## When to use
- (the signal in the problem statement that points to this pattern)

## Idea
${problemTitle ? `Worked example: ${problemTitle}\n` : ""}
## Template
\`\`\`cpp
// your C++ template here
\`\`\`

## Complexity
- Time:
- Space:

## Pitfalls / edge cases
-
`;
}
