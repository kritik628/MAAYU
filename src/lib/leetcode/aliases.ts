/**
 * LeetCode problems that were renamed after the sheet linked them.
 * Old slug (as on the sheet) → current slug (verified via LeetCode GraphQL).
 * Needed so auto-sync matches your accepted submissions, which use the current slug.
 */
export const LC_SLUG_ALIASES: Record<string, string> = {
  // #28 — verified 2026-12-16: "Find the Index of the First Occurrence in a String"
  "implement-strstr": "find-the-index-of-the-first-occurrence-in-a-string",
};

export const canonicalLcSlug = (slug: string | null) => (slug ? (LC_SLUG_ALIASES[slug] ?? slug) : null);
