/**
 * Parser for Striver's A2Z DSA Sheet as published on takeuforward.org.
 *
 * The sheet page is a Next.js app. Its full syllabus is embedded in the page's
 * React Server Components "flight" payload (`self.__next_f.push([1, "..."])`)
 * as a compact object: `{ fields, rows, roots }`, where each row is
 * `[schemaIndex, ...values]` and `fields[schemaIndex]` names the values.
 * Repeated values are de-duplicated into references like
 * "$33:props:data:sheet:sheet_syllabus:rows:52:18" (row 52, column 18).
 *
 * Nothing here invents data: every step, sub-step and problem comes from the page.
 */

export const TUF_ORIGIN = "https://takeuforward.org";
export const A2Z_SHEET_URL = `${TUF_ORIGIN}/prep-hub/strivers-a2z-dsa-sheet`;

export type A2ZItemKind = "practice" | "lesson";

export interface A2ZItem {
  externalId: number;
  slug: string;
  title: string;
  kind: A2ZItemKind;
  /** TUF's own difficulty tier: basic | core | pro (null for some lessons). */
  difficulty: string | null;
  estMinutes: number | null;
  isPremium: boolean;
  videoUrl: string | null;
  articleUrl: string | null;
  /** TUF's own practice/lesson page (always present). */
  tufUrl: string;
  leetcodeUrl: string | null;
  leetcodeSlug: string | null;
  topicTags: string[];
  patternTags: string[];
}

export interface A2ZSubStep {
  slug: string;
  title: string;
  items: A2ZItem[];
}

export interface A2ZStep {
  slug: string;
  title: string;
  subSteps: A2ZSubStep[];
}

export interface A2ZSheet {
  source: string;
  fetchedAt: string;
  steps: A2ZStep[];
}

interface RawSyllabus {
  fields: string[][];
  rows: unknown[][];
  roots: number[];
}

type Row = Record<string, unknown>;

/** Concatenate the string chunks pushed into `self.__next_f`. */
export function extractFlight(html: string): string {
  const re = /self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g;
  let out = "";
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      const arr = JSON.parse(m[1]);
      if (typeof arr[1] === "string") out += arr[1];
    } catch {
      /* non-JSON chunk; ignore */
    }
  }
  return out;
}

/** Find the JSON value that follows `"sheet_syllabus":` and parse it. */
export function extractSyllabus(flight: string): RawSyllabus {
  const key = '"sheet_syllabus":';
  const at = flight.indexOf(key);
  if (at < 0) throw new Error("sheet_syllabus not found in page data — the page format changed");
  const start = at + key.length;
  let depth = 0;
  let inStr = false;
  let end = start;
  for (; end < flight.length; end++) {
    const c = flight[end];
    if (inStr) {
      if (c === "\\") end++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) {
        end++;
        break;
      }
    }
  }
  const syl = JSON.parse(flight.slice(start, end)) as RawSyllabus;
  if (!Array.isArray(syl.fields) || !Array.isArray(syl.rows) || !Array.isArray(syl.roots)) {
    throw new Error("sheet_syllabus has an unexpected shape");
  }
  return syl;
}

function resolveRef(syl: RawSyllabus, v: unknown): unknown {
  if (typeof v !== "string" || !v.startsWith("$")) return v;
  const m = v.match(/sheet_syllabus:rows:(\d+(?::\d+)*)$/);
  if (!m) return v;
  let cur: unknown = syl.rows;
  for (const part of m[1].split(":")) {
    if (!Array.isArray(cur)) return null;
    cur = cur[Number(part)];
  }
  return cur;
}

function toRow(syl: RawSyllabus, raw: unknown[]): Row {
  const names = syl.fields[raw[0] as number] ?? [];
  const o: Row = {};
  names.forEach((k, i) => (o[k] = resolveRef(syl, raw[i + 1])));
  return o;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

function tagNames(v: unknown): string[] {
  return Array.isArray(v)
    ? v.map((t) => (t && typeof t === "object" ? str((t as Row).name) : null)).filter((x): x is string => !!x)
    : [];
}

export function leetcodeSlugFromUrl(url: string | null): string | null {
  if (!url) return null;
  const m = url.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
  return m ? m[1].toLowerCase() : null;
}

function absolutize(url: string | null): string | null {
  if (!url) return null;
  return url.startsWith("/") ? TUF_ORIGIN + url : url;
}

function toItem(r: Row): A2ZItem {
  const kind: A2ZItemKind = r.layoutType === "practice" ? "practice" : "lesson";
  const slug = String(r.slug);
  const leetcodeUrl = str(r.leetcode_link);
  const mins = typeof r.duration === "string" ? parseInt(r.duration, 10) : NaN;
  return {
    externalId: Number(r.id),
    slug,
    title: String(r.label).trim(),
    kind,
    difficulty: str(r.difficulty),
    estMinutes: Number.isFinite(mins) ? mins : null,
    isPremium: r.isPremium === true,
    videoUrl: str(r.yt_video),
    articleUrl: absolutize(str(r.free_blog_link)),
    tufUrl: `${TUF_ORIGIN}/${kind === "practice" ? "practice" : "learning"}/dsa/${slug}?source=strivers-a2z-dsa-sheet`,
    leetcodeUrl,
    leetcodeSlug: leetcodeSlugFromUrl(leetcodeUrl),
    topicTags: tagNames(r.topic_tags),
    patternTags: tagNames(r.pattern_tags),
  };
}

/** Build the step → sub-step → item tree. TUF's own "Contest" rows are skipped. */
export function buildSheet(syl: RawSyllabus, fetchedAt = new Date().toISOString()): A2ZSheet {
  const rows = syl.rows.map((r) => toRow(syl, r));

  const collectItems = (idx: number, acc: A2ZItem[]) => {
    const r = rows[idx];
    if (!r) return;
    if (r.type === "item") acc.push(toItem(r));
    else if (r.type === "category") for (const c of (r.children as number[]) ?? []) collectItems(c, acc);
  };

  const steps: A2ZStep[] = syl.roots.map((rootIdx) => {
    const step = rows[rootIdx];
    const subSteps: A2ZSubStep[] = [];
    const loose: A2ZItem[] = [];
    for (const c of (step.children as number[]) ?? []) {
      const child = rows[c];
      if (child.type === "category") {
        const items: A2ZItem[] = [];
        collectItems(c, items);
        subSteps.push({ slug: String(child.slug), title: String(child.label).trim(), items });
      } else if (child.type === "item") {
        loose.push(toItem(child));
      }
    }
    if (loose.length) subSteps.unshift({ slug: `${step.slug}-general`, title: "General", items: loose });
    return { slug: String(step.slug), title: String(step.label).trim(), subSteps };
  });

  return { source: A2Z_SHEET_URL, fetchedAt, steps };
}

export function parseSheetHtml(html: string, fetchedAt?: string): A2ZSheet {
  return buildSheet(extractSyllabus(extractFlight(html)), fetchedAt);
}

export interface SheetSummary {
  steps: { n: number; title: string; practice: number; lessons: number; withLeetcode: number }[];
  totalPractice: number;
  totalLessons: number;
  totalWithLeetcode: number;
  duplicateSlugs: string[];
}

export function summarize(sheet: A2ZSheet): SheetSummary {
  const seen = new Set<string>();
  const dup = new Set<string>();
  const steps = sheet.steps.map((s, i) => {
    const items = s.subSteps.flatMap((ss) => ss.items);
    const practice = items.filter((x) => x.kind === "practice");
    // Lessons may legitimately appear in two steps; problems must be unique.
    for (const it of practice) (seen.has(it.slug) ? dup : seen).add(it.slug);
    return {
      n: i + 1,
      title: s.title,
      practice: practice.length,
      lessons: items.length - practice.length,
      withLeetcode: practice.filter((x) => x.leetcodeSlug).length,
    };
  });
  return {
    steps,
    totalPractice: steps.reduce((a, s) => a + s.practice, 0),
    totalLessons: steps.reduce((a, s) => a + s.lessons, 0),
    totalWithLeetcode: steps.reduce((a, s) => a + s.withLeetcode, 0),
    duplicateSlugs: [...dup],
  };
}
