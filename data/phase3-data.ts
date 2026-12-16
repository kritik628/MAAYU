/**
 * Phase 3 static data: BarberBook dev tasks, the CS syllabus the planner walks,
 * and the diagnostic CS quiz. Editable — the planner reads these, nothing is hardcoded in logic.
 */

export interface TaskSeed {
  key: string;
  title: string;
  estMinutes: number;
}

/** Each resume-claim milestone broken into chunks that fit one plan block (≤ 2 h). */
export const MILESTONE_TASKS: Record<string, TaskSeed[]> = {
  "backend-postgres": [
    { key: "init", title: "Init Express + TypeScript API, folder structure, health route", estMinutes: 60 },
    { key: "schema", title: "Postgres in Docker + Prisma schema: shops, barbers, services, slots, bookings", estMinutes: 90 },
    { key: "crud", title: "CRUD endpoints for services and barbers", estMinutes: 90 },
    { key: "validation", title: "Request validation (zod) + central error handler", estMinutes: 60 },
    { key: "wire-frontend", title: "Seed script + connect the React frontend to the real API", estMinutes: 90 },
  ],
  "multitenant-rbac": [
    { key: "auth", title: "Users: bcrypt signup/login, JWT access + refresh tokens", estMinutes: 90 },
    { key: "roles", title: "Auth middleware + 4 roles (customer, barber, owner, admin)", estMinutes: 60 },
    { key: "tenant-scope", title: "Tenant scoping: shopId enforced on every query via middleware", estMinutes: 90 },
    { key: "endpoints", title: "Role endpoints until 25+ REST endpoints exist (owner, barber, customer, admin)", estMinutes: 120 },
    { key: "isolation-tests", title: "Tests proving cross-shop access is rejected (403/404)", estMinutes: 90 },
    { key: "endpoint-list", title: "Document the endpoint list + roles matrix in the README", estMinutes: 30 },
  ],
  "booking-concurrency": [
    { key: "exclusion", title: "Model bookings as tstzrange + btree_gist EXCLUDE constraint", estMinutes: 90 },
    { key: "txn-endpoint", title: "POST /bookings in a transaction; constraint violation → HTTP 409", estMinutes: 90 },
    { key: "load-test", title: "Load test: 30 parallel requests for one slot → 1 × 201 + 29 × 409; save the output", estMinutes: 60 },
    { key: "cancel", title: "Cancel / reschedule flows that keep the invariant", estMinutes: 60 },
  ],
  "realtime-slots": [
    { key: "rooms", title: "Socket.IO server with per-shop rooms + socket auth", estMinutes: 60 },
    { key: "emit", title: "Emit slot updates on book/cancel; client updates availability live", estMinutes: 90 },
    { key: "latency", title: "Measure update latency (timestamp in payload), record p50/p95 locally", estMinutes: 45 },
    { key: "reconnect", title: "Reconnect handling: refetch availability on reconnect", estMinutes: 45 },
  ],
  razorpay: [
    { key: "order", title: "Create-order endpoint (Razorpay test mode)", estMinutes: 60 },
    { key: "verify", title: "Frontend checkout + server-side signature verification", estMinutes: 90 },
    { key: "webhook", title: "Webhook endpoint: signature check + idempotency table", estMinutes: 90 },
    { key: "replay", title: "Test: replay the same webhook twice → exactly one state change", estMinutes: 45 },
  ],
  "tests-coverage": [
    { key: "setup", title: "Jest + Supertest setup against a test database", estMinutes: 60 },
    { key: "unit", title: "Unit tests for booking logic (overlaps, edge times, cancellations)", estMinutes: 90 },
    { key: "api", title: "API tests for auth, RBAC and tenant isolation", estMinutes: 90 },
    { key: "e2e", title: "Playwright: book-a-slot happy path end to end", estMinutes: 90 },
    { key: "coverage", title: "Coverage report ≥70% on booking logic, ≥40 tests total; save the report", estMinutes: 45 },
  ],
  "docker-ci": [
    { key: "docker", title: "Dockerfiles for API + frontend, docker-compose with Postgres", estMinutes: 90 },
    { key: "ci", title: "GitHub Actions: lint + tests on every PR", estMinutes: 60 },
    { key: "deploy", title: "Deploy (Railway/Render) + README badges and setup steps", estMinutes: 60 },
  ],
};

export type CsSubject = "OOPS" | "DBMS" | "OS" | "CN" | "LLD";

export interface CsSession {
  subject: CsSubject;
  key: string;
  title: string;
  minutes: number;
  resourceTopic: string; // Resource.topic to attach a link from
}

/** The CS fundamentals syllabus, in study order. One entry = one plan block. */
export const CS_SYLLABUS: CsSession[] = [
  { subject: "OOPS", key: "classes", title: "Classes, objects, access specifiers, this", minutes: 40, resourceTopic: "OOPS" },
  { subject: "OOPS", key: "ctors", title: "Constructors, destructors, copy constructor, rule of three", minutes: 45, resourceTopic: "OOPS" },
  { subject: "OOPS", key: "inheritance", title: "Inheritance types, diamond problem, virtual inheritance", minutes: 45, resourceTopic: "OOPS" },
  { subject: "OOPS", key: "polymorphism", title: "Overloading vs overriding, virtual functions, vtable", minutes: 45, resourceTopic: "OOPS" },
  { subject: "OOPS", key: "abstraction", title: "Abstract classes, pure virtual, interfaces; static & friend", minutes: 40, resourceTopic: "OOPS" },
  { subject: "DBMS", key: "er-keys", title: "ER model, keys (super, candidate, primary, foreign)", minutes: 40, resourceTopic: "DBMS" },
  { subject: "DBMS", key: "normalization", title: "Normalization: 1NF, 2NF, 3NF, BCNF with examples", minutes: 50, resourceTopic: "DBMS" },
  { subject: "DBMS", key: "acid", title: "Transactions, ACID, isolation levels and anomalies", minutes: 50, resourceTopic: "DBMS" },
  { subject: "DBMS", key: "indexing", title: "Indexing, B / B+ trees, clustered vs non-clustered", minutes: 45, resourceTopic: "DBMS" },
  { subject: "DBMS", key: "sql-1", title: "SQL: joins and GROUP BY (LeetCode SQL 50, first 12)", minutes: 50, resourceTopic: "SQL" },
  { subject: "DBMS", key: "sql-2", title: "SQL: subqueries, window functions (SQL 50, next 12)", minutes: 50, resourceTopic: "SQL" },
  { subject: "OS", key: "process", title: "Process vs thread, PCB, context switch, fork", minutes: 45, resourceTopic: "OS" },
  { subject: "OS", key: "scheduling", title: "CPU scheduling: FCFS, SJF, RR, priority (solve 3 numericals)", minutes: 50, resourceTopic: "OS" },
  { subject: "OS", key: "sync", title: "Synchronization: mutex, semaphore, producer–consumer, readers–writers", minutes: 50, resourceTopic: "OS" },
  { subject: "OS", key: "deadlock", title: "Deadlock: 4 conditions, prevention, Banker's algorithm", minutes: 45, resourceTopic: "OS" },
  { subject: "OS", key: "memory", title: "Paging, segmentation, TLB, virtual memory, page replacement", minutes: 55, resourceTopic: "OS" },
  { subject: "CN", key: "models", title: "OSI vs TCP/IP layers, what each layer does", minutes: 40, resourceTopic: "CN" },
  { subject: "CN", key: "tcp-udp", title: "TCP vs UDP, 3-way handshake, flow and congestion control", minutes: 50, resourceTopic: "CN" },
  { subject: "CN", key: "http", title: "HTTP/HTTPS, TLS handshake, cookies, REST", minutes: 45, resourceTopic: "CN" },
  { subject: "CN", key: "dns-url", title: "DNS + 'what happens when you type a URL'", minutes: 40, resourceTopic: "CN" },
  { subject: "CN", key: "ip", title: "IP addressing, subnetting, NAT, ARP", minutes: 45, resourceTopic: "CN" },
  { subject: "LLD", key: "solid", title: "SOLID principles with C++ examples", minutes: 45, resourceTopic: "LLD" },
  { subject: "LLD", key: "creational", title: "Creational patterns: Singleton, Factory, Builder", minutes: 45, resourceTopic: "LLD" },
  { subject: "LLD", key: "behavioral", title: "Strategy, Observer, State; Adapter, Decorator", minutes: 50, resourceTopic: "LLD" },
  { subject: "LLD", key: "parking-lot", title: "Machine coding: Parking lot (90 min, then compare)", minutes: 90, resourceTopic: "LLD" },
  { subject: "LLD", key: "splitwise", title: "Machine coding: Splitwise", minutes: 90, resourceTopic: "LLD" },
  { subject: "LLD", key: "elevator", title: "Machine coding: Elevator system", minutes: 90, resourceTopic: "LLD" },
  { subject: "LLD", key: "bookmyshow", title: "Machine coding: BookMyShow (reuse BarberBook ideas)", minutes: 90, resourceTopic: "LLD" },
];

export const CS_SUBJECTS: CsSubject[] = ["OOPS", "DBMS", "OS", "CN", "LLD"];

export interface QuizQuestion {
  id: string;
  subject: Exclude<CsSubject, "LLD">;
  q: string;
  options: string[];
  answer: number; // index into options
  why: string;
}

/** Diagnostic CS quiz: 3 questions per subject. Fixed (AI-generated quizzes arrive in Phase 5). */
export const DIAGNOSTIC_QUIZ: QuizQuestion[] = [
  {
    id: "oops-1",
    subject: "OOPS",
    q: "In C++, which feature gives runtime polymorphism?",
    options: ["Function overloading", "Virtual functions", "Templates", "Operator overloading"],
    answer: 1,
    why: "Virtual functions dispatch through the vtable at runtime; the others are resolved at compile time.",
  },
  {
    id: "oops-2",
    subject: "OOPS",
    q: "A class with at least one pure virtual function is…",
    options: ["final", "abstract: it cannot be instantiated", "static", "a friend class"],
    answer: 1,
    why: "A pure virtual function (= 0) makes the class abstract.",
  },
  {
    id: "oops-3",
    subject: "OOPS",
    q: "Deleting a derived object through a base pointer when the base destructor is NOT virtual…",
    options: ["runs both destructors normally", "is undefined behaviour (typically only the base destructor runs)", "is a compile error", "runs only the derived destructor"],
    answer: 1,
    why: "Without a virtual destructor the behaviour is undefined; in practice the derived part is not destroyed.",
  },
  {
    id: "dbms-1",
    subject: "DBMS",
    q: "Which isolation level prevents dirty reads but still allows non-repeatable reads?",
    options: ["Read uncommitted", "Read committed", "Repeatable read", "Serializable"],
    answer: 1,
    why: "Read committed only shows committed data, but a row can change between two reads in the same transaction.",
  },
  {
    id: "dbms-2",
    subject: "DBMS",
    q: "A relation in 2NF with no transitive dependency of non-prime attributes on a key is in…",
    options: ["1NF only", "3NF", "BCNF necessarily", "4NF"],
    answer: 1,
    why: "That is the definition of 3NF. BCNF is stricter (every determinant must be a superkey).",
  },
  {
    id: "dbms-3",
    subject: "DBMS",
    q: "Which SQL clause filters groups after aggregation?",
    options: ["WHERE", "HAVING", "ORDER BY", "LIMIT"],
    answer: 1,
    why: "WHERE filters rows before grouping; HAVING filters the groups.",
  },
  {
    id: "os-1",
    subject: "OS",
    q: "Which is NOT one of the four necessary conditions for deadlock?",
    options: ["Mutual exclusion", "Hold and wait", "Preemption", "Circular wait"],
    answer: 2,
    why: "The condition is NO preemption. Allowing preemption breaks deadlock.",
  },
  {
    id: "os-2",
    subject: "OS",
    q: "Threads of the same process share…",
    options: ["their stacks", "their registers", "the heap / address space", "their program counters"],
    answer: 2,
    why: "Each thread has its own stack, registers and PC; code, data and heap are shared.",
  },
  {
    id: "os-3",
    subject: "OS",
    q: "Thrashing happens when…",
    options: [
      "processes spend more time paging than executing because they have too few frames",
      "the CPU overheats",
      "two processes deadlock",
      "the scheduler uses round robin with a tiny quantum",
    ],
    answer: 0,
    why: "Too few frames → constant page faults → the system does mostly paging.",
  },
  {
    id: "cn-1",
    subject: "CN",
    q: "TCP connection establishment uses a…",
    options: ["2-way handshake", "3-way handshake", "4-way handshake", "no handshake"],
    answer: 1,
    why: "SYN, SYN-ACK, ACK. (Teardown is the 4-way one.)",
  },
  {
    id: "cn-2",
    subject: "CN",
    q: "DNS queries mostly use…",
    options: ["TCP port 80", "UDP port 53", "TCP port 443", "UDP port 67"],
    answer: 1,
    why: "UDP 53 for normal queries; TCP 53 for zone transfers and large responses.",
  },
  {
    id: "cn-3",
    subject: "CN",
    q: "A router mainly operates at which OSI layer?",
    options: ["Data link", "Network", "Transport", "Session"],
    answer: 1,
    why: "Routers forward packets by IP address: layer 3.",
  },
];

/** Diagnostic DSA patterns → the A2Z step they draw an unseen problem from (matched by step title). */
export const DIAGNOSTIC_PATTERNS: { pattern: string; stepMatch: RegExp }[] = [
  { pattern: "Binary Search", stepMatch: /binary search/i },
  { pattern: "Sliding Window / Two Pointer", stepMatch: /sliding window|two pointer|2 pointer/i },
  { pattern: "Stack / Queue", stepMatch: /stack/i },
  { pattern: "Trees", stepMatch: /^binary trees?$/i },
  { pattern: "Graphs", stepMatch: /graph/i },
  { pattern: "Dynamic Programming", stepMatch: /dynamic programming/i },
];
