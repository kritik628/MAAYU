import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { normalizeTags, parseQuery, planTopics, reviseOrder, scoreNote, snippet } from "@/lib/notebook/core";
import { isValidKey, LocalFileStorage, sniffImage } from "@/lib/storage";
import { aiProvider, geminiErrorMessage, jsonSchemaFor, PlanNote } from "@/lib/ai/senior";

const note = (over: Partial<Parameters<typeof scoreNote>[0]> = {}) => ({
  title: "Binary search on answer",
  topic: "Binary Search",
  bodyMd: "Use when the answer is monotonic. lo = min, hi = max; check(mid).\n```cpp\nwhile (lo < hi) {}\n```",
  tags: ["template", "monotonic"],
  problemTitles: ["Koko Eating Bananas"],
  ...over,
});

describe("notebook search", () => {
  it("parses words, quoted phrases and #tags", () => {
    expect(parseQuery('Binary  "lower bound" #Template #two pointers')).toEqual({ terms: ["binary", "lower bound", "pointers"], tags: ["template", "two"] });
  });
  it("every word must match (AND); title outranks body", () => {
    expect(scoreNote(note(), parseQuery("binary monotonic"))).toBeGreaterThan(0);
    expect(scoreNote(note(), parseQuery("binary dijkstra"))).toBeNull();
    const inTitle = scoreNote(note(), parseQuery("answer"))!;
    const inBody = scoreNote(note({ title: "BS" }), parseQuery("answer"))!;
    expect(inTitle).toBeGreaterThan(inBody);
  });
  it("finds a note through a linked problem's title", () => {
    expect(scoreNote(note(), parseQuery("koko"))).toBeGreaterThan(0);
  });
  it("#tag filters are exact", () => {
    expect(scoreNote(note(), parseQuery("#template"))).toBe(0);
    expect(scoreNote(note(), parseQuery("#temp"))).toBeNull();
  });
  it("snippet hides code and centres on the match", () => {
    const s = snippet("Intro text. " + "x ".repeat(100) + "the monotonic part matters. ```cpp\nint a;\n```", ["monotonic"], 60);
    expect(s).toContain("monotonic");
    expect(s.startsWith("…")).toBe(true);
    expect(snippet("a ```cpp\nint secret;\n``` b", [])).not.toContain("secret");
  });
  it("tags are normalised and capped", () => {
    expect(normalizeTags("#Two Pointers, DP!, dp , c++")).toEqual(["two", "pointers", "dp", "c++"]);
    expect(normalizeTags(Array.from({ length: 20 }, (_, i) => `t${i}`))).toHaveLength(12);
  });
});

describe("revise mode", () => {
  it("maps today's plan to notebook topics", () => {
    expect(
      planTopics([
        { kind: "DSA_NEW", topic: null, problemId: 1, stepTitle: "Binary Search" },
        { kind: "DSA_REVISION", topic: null, problemId: 2, stepTitle: "Binary Search" },
        { kind: "CS", topic: "CS:OS:scheduling", problemId: null },
        { kind: "PROJECT", topic: null, problemId: null },
      ]),
    ).toEqual(["Binary Search", "OS", "BarberBook"]);
  });
  it("never re-read first, then the oldest", () => {
    const now = Date.parse("2026-12-16T10:00:00Z");
    const d = (days: number | null) => (days == null ? null : new Date(now - days * 86400000));
    const notes = [
      { id: 1, lastReviewedAt: d(1), createdAt: new Date(0) },
      { id: 2, lastReviewedAt: null, createdAt: new Date(0) },
      { id: 3, lastReviewedAt: d(20), createdAt: new Date(0) },
    ];
    expect(reviseOrder(notes, now).map((n) => n.id)).toEqual([2, 3, 1]);
  });
});

describe("image storage", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  let dir = "";
  afterAll(async () => dir && rm(dir, { recursive: true, force: true }));

  it("only accepts keys it generates (no path traversal)", () => {
    expect(isValidKey("notes/123e4567-e89b-12d3-a456-426614174000.png")).toBe(true);
    for (const k of ["../.env", "notes/../../.env", "notes/x.png", "notes/123e4567-e89b-12d3-a456-426614174000.svg", "/etc/passwd"]) expect(isValidKey(k)).toBe(false);
  });
  it("sniffs real image bytes, not the declared type", () => {
    expect(sniffImage(png)).toBe("image/png");
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });
  it("put → get → delete round trip on local disk", async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "senior-store-"));
    const s = new LocalFileStorage(dir);
    const key = await s.put("notes", png, "image/png");
    expect(isValidKey(key)).toBe(true);
    expect((await s.get(key))?.body.equals(png)).toBe(true);
    expect((await s.get(key))?.mimeType).toBe("image/png");
    await s.delete(key);
    expect(await s.get(key)).toBeNull();
    await expect(s.put("notes", png, "text/html")).rejects.toThrow();
  });
});

describe("AI provider", () => {
  const saved = { ...process.env };
  afterEach(() => {
    for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GEMINI_API_KEY", "AI_PROVIDER"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });
  const env = (e: Record<string, string>) => {
    for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "GEMINI_API_KEY", "AI_PROVIDER"]) delete process.env[k];
    Object.assign(process.env, e);
  };

  it("picks Claude when its key is set, Gemini otherwise, none without keys", () => {
    env({});
    expect(aiProvider()).toBeNull();
    env({ GEMINI_API_KEY: "g" });
    expect(aiProvider()).toBe("gemini");
    env({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a" });
    expect(aiProvider()).toBe("claude");
  });
  it("AI_PROVIDER forces a provider only if its key exists", () => {
    env({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a", AI_PROVIDER: "gemini" });
    expect(aiProvider()).toBe("gemini");
    env({ ANTHROPIC_API_KEY: "a", AI_PROVIDER: "gemini" });
    expect(aiProvider()).toBe("claude");
  });
  it("zod schemas convert to plain JSON Schema for Gemini", () => {
    const js = jsonSchemaFor(PlanNote);
    expect(js.$schema).toBeUndefined();
    expect(js.type).toBe("object");
    expect(Object.keys(js.properties as object)).toEqual(["yesterday", "whyThisPlan", "tips"]);
  });
  it("Gemini HTTP errors become readable messages", () => {
    expect(geminiErrorMessage({ status: 429, message: "x" })).toMatch(/quota/);
    expect(geminiErrorMessage({ status: 403, message: "x" })).toMatch(/GEMINI_API_KEY/);
    expect(geminiErrorMessage(new Error("network down"))).toMatch(/network down/);
  });
});

describe("snippet cleanup", () => {
  it("drops list and checkbox markers", () => {
    expect(snippet("- [x] lower bound\n- [ ] upper bound\n1. third", [])).toBe("lower bound upper bound third");
  });
});
