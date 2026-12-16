/**
 * Initial data. Seeded once; everything here is editable in the app afterwards
 * (re-seeding never overwrites the profile or your progress).
 */

export const profileSeed = {
  name: "Kritik Aggarwal",
  college: "Delhi Technological University (DTU)",
  degree: "B.Tech",
  gradYear: 2027,
  // "~4 months away" as of mid-Dec 2026. Edit on the profile page.
  placementSeasonStart: new Date("2027-04-15T00:00:00+05:30"),
  primaryGoal:
    "Amazon SDE. If not Amazon, be fully ready for every other 20+ LPA company that comes to DTU.",
  language: "C++",
  dsaLevel: "intermediate",
  leetcodeHandle: "Kritik_aggarwal2006",
  codeforcesHandle: null as string | null,
  strengths: ["Array", "Hash Table", "Tree", "Two Pointers"],
  weakTopics: ["Dynamic Programming", "Backtracking", "Graphs", "Contests (no rating yet)"],
  biggestProblem:
    "Procrastination. Needs structure, small daily wins, and someone who notices slips and re-plans instead of letting me fall behind silently.",
  notes: "~170 LeetCode problems solved. Some DP/Backtracking. No contest rating yet.",
  dailyHoursDefault: 4,
};

type Tier = "AMAZON" | "PRODUCT" | "FINTECH" | "STARTUP";
export const targetSeed: { name: string; avgCtcLpa: number | null; tier: Tier; isPrimary?: boolean }[] = [
  { name: "Amazon", avgCtcLpa: null, tier: "AMAZON", isPrimary: true },
  { name: "Atlassian", avgCtcLpa: 66, tier: "PRODUCT" },
  { name: "Microsoft", avgCtcLpa: 51, tier: "PRODUCT" },
  { name: "Salesforce", avgCtcLpa: 48, tier: "PRODUCT" },
  { name: "Intuit", avgCtcLpa: 47, tier: "PRODUCT" },
  { name: "Adobe", avgCtcLpa: 43, tier: "PRODUCT" },
  { name: "Uber", avgCtcLpa: 41, tier: "PRODUCT" },
  { name: "Tekion", avgCtcLpa: 41, tier: "PRODUCT" },
  { name: "Expedia", avgCtcLpa: 40, tier: "PRODUCT" },
  { name: "Media.Net", avgCtcLpa: 39, tier: "PRODUCT" },
  { name: "Visa", avgCtcLpa: 35.5, tier: "FINTECH" },
  { name: "Flipkart", avgCtcLpa: 33.5, tier: "PRODUCT" },
  { name: "Arcesium", avgCtcLpa: 32, tier: "FINTECH" },
  { name: "Sprinklr", avgCtcLpa: 30, tier: "PRODUCT" },
  { name: "Morgan Stanley", avgCtcLpa: 29, tier: "FINTECH" },
  { name: "ETHOS", avgCtcLpa: 25, tier: "PRODUCT" },
  { name: "Cisco", avgCtcLpa: 24.6, tier: "PRODUCT" },
  { name: "Wells Fargo", avgCtcLpa: 24, tier: "FINTECH" },
  { name: "JPMC", avgCtcLpa: 23.6, tier: "FINTECH" },
  { name: "Sauce Labs", avgCtcLpa: 23, tier: "PRODUCT" },
  { name: "KKR", avgCtcLpa: 22.9, tier: "FINTECH" },
  { name: "Bloomberg", avgCtcLpa: 22, tier: "FINTECH" },
  { name: "UnifyApps", avgCtcLpa: 20, tier: "STARTUP" },
  { name: "Procol", avgCtcLpa: 20, tier: "STARTUP" },
  { name: "SquadStack", avgCtcLpa: 20, tier: "STARTUP" },
  { name: "ClearTax", avgCtcLpa: 20, tier: "STARTUP" },
  { name: "GEP", avgCtcLpa: 20, tier: "STARTUP" },
];

export const projectSeed = {
  name: "BarberBook 2.0",
  repoUrl: "https://github.com/kritik628/barberbook",
  summary:
    "Appointment booking platform for barbershops. Done: static prototype + React frontend (service selection, barber selection, booking summary).",
  stack: ["React", "Node.js", "Express", "PostgreSQL", "Prisma", "Socket.IO", "Razorpay", "Docker"],
};

type MilestoneSeed = {
  key: string;
  title: string;
  resumeClaim: string;
  acceptance: string;
  status?: "NOT_STARTED" | "IN_PROGRESS" | "DONE" | "VERIFIED";
  questions: string[];
};

export const milestoneSeed: MilestoneSeed[] = [
  {
    key: "react-frontend",
    title: "React frontend: service → barber → booking summary",
    resumeClaim: "React frontend for service selection, barber selection and booking summary.",
    acceptance: "Flow works end-to-end in the browser; link the commit.",
    status: "DONE",
    questions: [
      "How is booking state shared across the service → barber → summary steps? Why that approach?",
      "How would you show live slot availability without re-fetching the whole page?",
      "What happens on the client if the slot you picked is taken before you confirm?",
    ],
  },
  {
    key: "backend-postgres",
    title: "Express + PostgreSQL + Prisma backend",
    resumeClaim: "Node.js/Express REST backend on PostgreSQL with Prisma.",
    acceptance: "Server runs against Postgres; Prisma schema + migrations committed; seed script works.",
    questions: [
      "Walk me through your schema. Which indexes did you add and why?",
      "Why Prisma over raw SQL or another ORM? Where did Prisma get in your way?",
      "How do you run migrations safely in production?",
      "N+1 queries: where could they appear in BarberBook and how do you avoid them?",
    ],
  },
  {
    key: "multitenant-rbac",
    title: "Multi-tenant SaaS, 4 roles, JWT + RBAC, 25+ endpoints",
    resumeClaim:
      "Multi-tenant SaaS with 4 roles (customer, barber, shop owner, platform admin) and per-shop data isolation across 25+ REST endpoints using JWT auth + RBAC.",
    acceptance:
      "25+ endpoints listed (route table). Tests prove each role cannot read/write another shop's data (403/404).",
    questions: [
      "How does RBAC enforce tenant isolation? Where exactly is shopId checked?",
      "What's in your JWT payload? How do you handle expiry, refresh and revocation?",
      "A shop owner changes the shopId in the URL. Walk me through what stops them.",
      "Row-level security in Postgres vs application-level checks: trade-offs?",
      "How do you test that every endpoint is tenant-scoped, not just the ones you remembered?",
    ],
  },
  {
    key: "booking-concurrency",
    title: "Concurrency-safe booking engine (transactions + exclusion constraints)",
    resumeClaim:
      "Concurrency-safe booking engine using PostgreSQL transactions and exclusion constraints; 30 simultaneous requests for one slot → exactly 1 confirmed + 29 HTTP 409.",
    acceptance:
      "Load-test script + output showing 1×201 and 29×409 for 30 concurrent requests on one slot; constraint in a migration.",
    questions: [
      "Why exclusion constraints over row locks (SELECT … FOR UPDATE)?",
      "Write the exclusion constraint. Why do you need btree_gist?",
      "Which isolation level do you use and why? What anomaly would READ COMMITTED allow here?",
      "How do you map the constraint violation to a 409? Which Postgres error code is it?",
      "How did you run the 30-concurrent-request test, and how do you know they were truly concurrent?",
    ],
  },
  {
    key: "realtime-slots",
    title: "Real-time slot availability via Socket.IO (~200–300 ms)",
    resumeClaim: "Real-time slot availability via Socket.IO with ~200–300 ms update latency (measured locally).",
    acceptance: "Measurement script/output: timestamp on booking commit → timestamp on client receipt, over N runs.",
    questions: [
      "What happens if Socket.IO disconnects? How does the client recover missed updates?",
      "How did you measure 200–300 ms? What dominates that latency?",
      "Rooms: how do you scope events to one shop/barber/day?",
      "How would this scale to multiple Node instances? (Redis adapter, sticky sessions)",
      "Do you emit before or after the transaction commits? Why does it matter?",
    ],
  },
  {
    key: "razorpay",
    title: "Razorpay (test mode): signature verification + idempotent webhooks",
    resumeClaim:
      "Razorpay payments (test mode) with server-side signature verification and idempotent webhook handling.",
    acceptance: "Test proves a replayed webhook is processed exactly once; signature check rejects tampered payloads.",
    questions: [
      "How do you make webhooks idempotent?",
      "How is the Razorpay signature computed and verified? Why server-side?",
      "Payment succeeds but your server crashes before confirming the booking. What happens?",
      "How do you reconcile a booking hold with payment timeout?",
    ],
  },
  {
    key: "tests-coverage",
    title: "40+ automated tests, ~70% coverage on booking logic",
    resumeClaim: "40+ automated tests (Jest, Supertest, Playwright), ~70% coverage on booking logic.",
    acceptance: "CI log showing test count ≥ 40 and coverage report for the booking module ≥ ~70%.",
    questions: [
      "What did you unit test vs integration test vs E2E test, and why that split?",
      "How do you test against a real Postgres in CI? How do you isolate tests?",
      "Which bug did your tests actually catch?",
      "Why is 70% coverage on booking logic meaningful, and what does coverage not tell you?",
    ],
  },
  {
    key: "docker-ci",
    title: "Dockerised + GitHub Actions CI (+ deploy)",
    resumeClaim: "Dockerised, CI via GitHub Actions.",
    acceptance: "docker compose up runs app + Postgres; link a green GitHub Actions run.",
    questions: [
      "Walk me through your Dockerfile. How did you keep the image small?",
      "What does your CI pipeline do, step by step? How long does it take?",
      "How are secrets handled in CI and in the container?",
    ],
  },
];

type ResourceSeed = { title: string; url: string; topic: string; kind: string; description?: string };

export const resourceSeed: ResourceSeed[] = [
  // DSA backbone
  { title: "Striver's A2Z DSA Sheet", url: "https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet", topic: "DSA", kind: "SHEET" },
  { title: "Striver's SDE Sheet", url: "https://takeuforward.org/interviews/strivers-sde-sheet-top-coding-interview-problems", topic: "DSA", kind: "SHEET" },
  { title: "LeetCode Top Interview 150", url: "https://leetcode.com/studyplan/top-interview-150/", topic: "DSA", kind: "PRACTICE" },
  { title: "LeetCode 75", url: "https://leetcode.com/studyplan/leetcode-75/", topic: "DSA", kind: "PRACTICE" },
  { title: "NeetCode Roadmap", url: "https://neetcode.io/roadmap", topic: "DSA", kind: "SHEET" },
  { title: "cp-algorithms", url: "https://cp-algorithms.com/", topic: "DSA", kind: "ARTICLE", description: "Reference for graphs, DSU, strings, number theory." },
  { title: "CSES Problem Set", url: "https://cses.fi/problemset/", topic: "DSA", kind: "PRACTICE" },
  { title: "USACO Guide", url: "https://usaco.guide/", topic: "DSA", kind: "COURSE" },
  // Contests
  { title: "LeetCode Contests", url: "https://leetcode.com/contest/", topic: "CONTEST", kind: "PRACTICE" },
  { title: "Codeforces Contests", url: "https://codeforces.com/contests", topic: "CONTEST", kind: "PRACTICE" },
  // CS fundamentals
  { title: "GFG — Operating Systems", url: "https://www.geeksforgeeks.org/operating-systems/", topic: "OS", kind: "ARTICLE" },
  { title: "OSTEP (free OS book)", url: "https://pages.cs.wisc.edu/~remzi/OSTEP/", topic: "OS", kind: "PDF" },
  { title: "GFG — DBMS", url: "https://www.geeksforgeeks.org/dbms/", topic: "DBMS", kind: "ARTICLE" },
  { title: "LeetCode SQL 50", url: "https://leetcode.com/studyplan/top-sql-50/", topic: "SQL", kind: "PRACTICE" },
  { title: "SQLBolt", url: "https://sqlbolt.com/", topic: "SQL", kind: "COURSE" },
  { title: "GFG — Computer Networks", url: "https://www.geeksforgeeks.org/computer-network-tutorials/", topic: "CN", kind: "ARTICLE" },
  { title: "GFG — OOPs in C++", url: "https://www.geeksforgeeks.org/object-oriented-programming-in-cpp/", topic: "OOPS", kind: "ARTICLE" },
  { title: "LearnCpp", url: "https://www.learncpp.com/", topic: "OOPS", kind: "COURSE" },
  // LLD / design
  { title: "Refactoring.Guru — Design Patterns", url: "https://refactoring.guru/design-patterns", topic: "LLD", kind: "ARTICLE" },
  { title: "awesome-low-level-design", url: "https://github.com/ashishps1/awesome-low-level-design", topic: "LLD", kind: "ARTICLE", description: "Classic machine-coding problems with solutions." },
  { title: "SOLID principles (DigitalOcean)", url: "https://www.digitalocean.com/community/conceptual-articles/s-o-l-i-d-the-first-five-principles-of-object-oriented-design", topic: "LLD", kind: "ARTICLE" },
  { title: "System Design Primer", url: "https://github.com/donnemartin/system-design-primer", topic: "LLD", kind: "ARTICLE" },
  // Amazon
  { title: "Amazon Leadership Principles", url: "https://atoz.amazon/en-us/discover/leadership-principles", topic: "AMAZON", kind: "DOCS" },
  { title: "Amazon — How we hire", url: "https://atoz.amazon/en-us/jobs/hiring-process", topic: "AMAZON", kind: "DOCS" },
  // Interview / resume
  { title: "Tech Interview Handbook — Resume", url: "https://www.techinterviewhandbook.org/resume/", topic: "RESUME", kind: "ARTICLE" },
  { title: "Tech Interview Handbook — Behavioral", url: "https://www.techinterviewhandbook.org/behavioral-interview/", topic: "BEHAVIORAL", kind: "ARTICLE" },
  { title: "IndiaBix — Aptitude", url: "https://www.indiabix.com/", topic: "APTITUDE", kind: "PRACTICE" },
  // BarberBook stack docs
  { title: "PostgreSQL — Exclusion constraints", url: "https://www.postgresql.org/docs/current/ddl-constraints.html", topic: "PROJECT", kind: "DOCS" },
  { title: "PostgreSQL — Transaction isolation", url: "https://www.postgresql.org/docs/current/transaction-iso.html", topic: "PROJECT", kind: "DOCS" },
  { title: "Prisma — Transactions", url: "https://www.prisma.io/docs/orm/prisma-client/queries/transactions", topic: "PROJECT", kind: "DOCS" },
  { title: "Socket.IO docs", url: "https://socket.io/docs/v4/", topic: "PROJECT", kind: "DOCS" },
  { title: "Razorpay — Webhooks", url: "https://razorpay.com/docs/webhooks/", topic: "PROJECT", kind: "DOCS" },
  { title: "Jest — Getting started", url: "https://jestjs.io/docs/getting-started", topic: "PROJECT", kind: "DOCS" },
  { title: "Supertest", url: "https://github.com/ladjs/supertest", topic: "PROJECT", kind: "DOCS" },
  { title: "Playwright docs", url: "https://playwright.dev/docs/intro", topic: "PROJECT", kind: "DOCS" },
  { title: "Docker — Get started", url: "https://docs.docker.com/get-started/", topic: "PROJECT", kind: "DOCS" },
  { title: "GitHub Actions docs", url: "https://docs.github.com/en/actions", topic: "PROJECT", kind: "DOCS" },
  { title: "k6 load testing", url: "https://grafana.com/docs/k6/latest/", topic: "PROJECT", kind: "DOCS" },
  { title: "JWT introduction", url: "https://www.jwt.io/introduction", topic: "PROJECT", kind: "DOCS" },
];
