// String "enums" (portable across SQLite and Postgres). Validate inputs against these.

export const PROBLEM_STATUS = ["NOT_STARTED", "SOLVED", "REVISED", "MASTERED"] as const;
export type ProblemStatus = (typeof PROBLEM_STATUS)[number];
export const PROBLEM_STATUS_LABEL: Record<ProblemStatus, string> = {
  NOT_STARTED: "Not started",
  SOLVED: "Solved",
  REVISED: "Revised",
  MASTERED: "Mastered",
};

export const SELF_RATING = ["EASY", "STRUGGLED", "NEEDED_SOLUTION"] as const;
export type SelfRating = (typeof SELF_RATING)[number];
export const SELF_RATING_LABEL: Record<SelfRating, string> = {
  EASY: "Easy for me",
  STRUGGLED: "Struggled",
  NEEDED_SOLUTION: "Needed solution",
};

export const MILESTONE_STATUS = ["NOT_STARTED", "IN_PROGRESS", "DONE", "VERIFIED"] as const;

export const COMPANY_TIER = ["AMAZON", "PRODUCT", "FINTECH", "STARTUP"] as const;
export const COMPANY_TIER_LABEL: Record<(typeof COMPANY_TIER)[number], string> = {
  AMAZON: "Amazon",
  PRODUCT: "Product",
  FINTECH: "Fintech / banks",
  STARTUP: "Startups",
};

export const RESOURCE_TOPICS = [
  "DSA", "CONTEST", "OS", "DBMS", "SQL", "CN", "OOPS", "LLD", "AMAZON", "BEHAVIORAL", "RESUME", "APTITUDE", "PROJECT", "OTHER",
] as const;
export const RESOURCE_KINDS = ["SHEET", "ARTICLE", "PDF", "VIDEO", "PRACTICE", "COURSE", "DOCS"] as const;
