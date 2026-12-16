import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildSheet, extractFlight, extractSyllabus, leetcodeSlugFromUrl, parseSheetHtml, summarize, type A2ZSheet } from "@/lib/a2z/parse";
import { classify } from "@/lib/links/check";
import { canonicalLcSlug } from "@/lib/leetcode/aliases";

// A tiny page shaped like takeuforward's: syllabus inside a flight chunk, with a
// de-duplicated "$..." reference, a nested category, a lesson and a contest row.
const syllabus = {
  fields: [
    ["id", "slug", "type", "label", "children"],
    ["id", "slug", "type", "layoutType", "label", "duration", "yt_video", "free_blog_link", "leetcode_link", "isPremium", "topic_tags", "pattern_tags", "difficulty"],
    ["id", "slug", "type", "label"],
  ],
  rows: [
    [0, 1, "arrays", "category", "Arrays", [1, 4, 5]],
    [0, 2, "faqs-medium", "category", "FAQs(Medium)", [2, 3]],
    [1, 10, "two-sum", "item", "practice", "Two Sum", "17 min", "https://youtu.be/x", "/blogs/two-sum", "https://leetcode.com/problems/two-sum/", false, [{ name: "Hashing" }], [{ name: "Complement lookup" }], "core"],
    [1, 11, "kadane", "item", "practice", "Kadane", "20 min", null, null, null, true, "$33:props:data:sheet:sheet_syllabus:rows:2:11", [], "pro"],
    [1, 12, "arrays-intro", "item", "learning", "Arrays intro", "5 min", null, null, null, false, [], [], null],
    [2, 13, "contest", "contest", "Contest"],
  ],
  roots: [0],
};

function pageHtml() {
  const payload = `0:["$","div",null,{"sheet_syllabus":${JSON.stringify(syllabus)}}]\n`;
  return `<html><script>self.__next_f.push([0])</script><script>self.__next_f.push(${JSON.stringify([1, payload])})</script></html>`;
}

describe("A2Z parser", () => {
  it("extracts the syllabus from flight data", () => {
    const syl = extractSyllabus(extractFlight(pageHtml()));
    expect(syl.rows).toHaveLength(6);
  });

  it("builds steps, sub-steps and items; skips contests", () => {
    const sheet = parseSheetHtml(pageHtml(), "2026-12-16T00:00:00Z");
    expect(sheet.steps).toHaveLength(1);
    const step = sheet.steps[0];
    expect(step.title).toBe("Arrays");
    // the lesson directly under the step lands in a "General" sub-step first
    expect(step.subSteps.map((s) => s.title)).toEqual(["General", "FAQs(Medium)"]);
    const [twoSum, kadane] = step.subSteps[1].items;
    expect(twoSum).toMatchObject({
      kind: "practice",
      leetcodeSlug: "two-sum",
      articleUrl: "https://takeuforward.org/blogs/two-sum",
      tufUrl: "https://takeuforward.org/practice/dsa/two-sum?source=strivers-a2z-dsa-sheet",
      estMinutes: 17,
      topicTags: ["Hashing"],
    });
    // "$..." reference resolves to row 2, column 11 (two-sum's topic tags)
    expect(kadane.topicTags).toEqual(["Hashing"]);
    expect(kadane.isPremium).toBe(true);
    expect(kadane.leetcodeSlug).toBeNull();
  });

  it("summarizes counts and flags duplicate problems", () => {
    const sheet = parseSheetHtml(pageHtml());
    const s = summarize(sheet);
    expect(s.totalPractice).toBe(2);
    expect(s.totalLessons).toBe(1);
    expect(s.totalWithLeetcode).toBe(1);
    expect(s.duplicateSlugs).toEqual([]);
    const dup: A2ZSheet = { ...sheet, steps: [sheet.steps[0], sheet.steps[0]] };
    expect(summarize(dup).duplicateSlugs.sort()).toEqual(["kadane", "two-sum"]);
  });

  it("throws clearly when the page format changes", () => {
    expect(() => extractSyllabus("nothing here")).toThrow(/page format changed/);
  });

  it("parses LeetCode slugs and aliases renamed problems", () => {
    expect(leetcodeSlugFromUrl("https://leetcode.com/problems/Two-Sum/description/")).toBe("two-sum");
    expect(leetcodeSlugFromUrl("https://www.geeksforgeeks.org/x")).toBeNull();
    expect(canonicalLcSlug("implement-strstr")).toBe("find-the-index-of-the-first-occurrence-in-a-string");
    expect(canonicalLcSlug("two-sum")).toBe("two-sum");
  });

  it("matches the committed live snapshot's shape", () => {
    const snap = JSON.parse(readFileSync(join(__dirname, "..", "data", "a2z-sheet.json"), "utf8")) as A2ZSheet;
    const s = summarize(snap);
    expect(s.steps.length).toBeGreaterThanOrEqual(18);
    expect(s.totalPractice).toBeGreaterThan(400);
    expect(s.duplicateSlugs).toEqual([]);
    expect(buildSheet).toBeTypeOf("function");
  });
});

describe("link classification", () => {
  it("classifies HTTP results", () => {
    expect(classify(200)).toBe("OK");
    expect(classify(403)).toBe("FLAGGED");
    expect(classify(429)).toBe("FLAGGED");
    expect(classify(404)).toBe("DEAD");
    expect(classify(500)).toBe("DEAD");
    expect(classify(null, "ENOTFOUND")).toBe("DEAD");
  });
});
