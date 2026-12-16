# Maayu: placement-prep mentor

A personal app that plans each day, tracks DSA on Striver's A2Z sheet, runs revision,
tests and mock interviews, and acts like an honest senior who has seen placements.
Built for one person (single user, no sign-up), to run on your own laptop.

**What's in it:** Today (check-in → time-boxed plan), focus mode, DSA sheet, revision sprints,
tests and OA simulations, mock interviews, notebook, contests, progress and readiness, roadmap,
placement tracker, BarberBook (resume project), resources, and Maayu (the AI mentor chat).

## Run it on your laptop

Requires Node 20+. Maayu runs as an **always-on background engine** on this laptop:

* **Open it:** the **Maayu** icon on the desktop (or type "Maayu" in Windows search). It opens in its own Chrome
  window with no tabs or address bar. If the engine isn't running yet, a "waking up" screen shows for a few seconds.
* **Always on:** `launcher/engine.vbs` sits in your Windows Startup folder ("Maayu engine"), so the engine starts at
  sign-in with no window. If it ever crashes it restarts by itself within ~10 s. It rebuilds only when the app's code changed.
* **Works on its own:** every 3 hours it syncs LeetCode + Codeforces (marks solved A2Z problems, imports and analyzes
  contests), on Sunday evening it runs the weekly review, and once a day it makes a backup. It runs whenever the laptop is
  on and awake; while the laptop sleeps nothing runs, and it catches up a couple of minutes after it wakes or restarts.
* **Stop it:** "Stop Maayu" in Windows search. **Logs:** `logs/maayu.log`.
* Only this laptop can reach it (127.0.0.1). Your phone gets in through Tailscale (below).
* `Start Maayu.cmd` does the same as the icon.

First-time setup by hand (the start script does the same):

```bash
npm install                   # also generates the Prisma client
cp .env.example .env          # fill in your handles; AI keys optional (see "AI")
npx prisma migrate dev        # creates prisma/dev.db
npm run db:seed               # profile, targets, BarberBook, resources, A2Z sheet
npm run dev                   # http://localhost:3000
```

Then: **Profile** (hours per day, CGPA, handles) → **Sync now** on Today → take the **diagnostic**
once → check in on Today every morning.

## Sign in with Google (only your account)

Set `ALLOWED_EMAIL` plus a Google OAuth client, and every page asks you to sign in with that Google account
(once per device, remembered 30 days). Any other Google account is turned away. Maayu asks Google only for your
email address: no Gmail, Drive or contacts access.

1. Go to console.cloud.google.com → create a project (any name, e.g. "Maayu").
2. **APIs & Services → OAuth consent screen:** User type **External**, app name "Maayu", your email as support and developer contact. Under **Test users** add your Gmail. Leave it in "Testing"; that's fine for one person.
3. **Credentials → Create credentials → OAuth client ID →** type **Web application**. Under **Authorized redirect URIs** add
   `http://localhost:3000/api/auth/google/callback` (and, if you use Tailscale below, `https://<your-machine>.<tailnet>.ts.net/api/auth/google/callback`).
4. Copy the **Client ID** and **Client secret** into `.env` yourself (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`). Never paste them into a chat.
5. Restart Maayu and open http://localhost:3000 (use `localhost`, not `127.0.0.1`: Google matches the address exactly).

`APP_PASSWORD` still works as well, or instead. With neither set, Maayu is open to whoever can reach it (only this laptop, by default).

## Backups (your data never lives in one place)

Everything you do is in `prisma/dev.db` (and notebook pictures in `uploads/`). While Maayu runs it makes **one backup a day**
(a consistent SQLite snapshot plus the pictures) and keeps the last 14 days. By default they go to `backups/`; set
`BACKUP_DIR` to a **Google Drive for desktop** or OneDrive folder and they're also in the cloud:

```
BACKUP_DIR="G:/My Drive/Maayu backups"
```

`npm run backup` makes one right now. **To restore:** stop Maayu, copy `maayu-YYYY-MM-DD/senior.db` over `prisma/dev.db`
(and its `uploads/` folder over `uploads/`), start again.

## On your phone

* **Tailscale (recommended, free for personal use):** install Tailscale on the laptop and the phone, sign in to both with the same account, then on the laptop run `tailscale serve --bg 3000`. Open the `https://<your-machine>.<tailnet>.ts.net` address it prints. Only devices in your tailnet can reach it; add that address as a redirect URI for Google sign-in (step 3 above) and set `APP_URL` to it.
* **Anywhere without the laptop on:** deploy it (below) and open the Railway URL.
* **Add to Home Screen** (Safari: Share → Add to Home Screen; Chrome: ⋮ → Add to Home screen). It opens full screen with its own icon, like an app.

On a phone the top bar shows the current page; tap it for every page. Every screen fits 375 px wide.

## Study theme

Soft warm dark by default, a light **paper** theme (☀ / ☾ in the top bar, remembered per device),
one muted sage accent, serif headings, comfortable line length. Ticking an item gives a small check animation;
there are no points, badges or confetti. Animations are switched off if your system asks for reduced motion.

## Doodles and the duck

Behind every page is a hand-drawn margin: rubber duck, chai, rocket, ramen, a binary tree, a bug getting crossed out,
scribbles like "LGTM!" and "O(log n)". They float a little, stay faint behind the text column, and thin out on phones.
The rubber duck in the corner is your debugging buddy: tap it for a line. The Quiet room stays calm.

## Posters and the Quiet room

* **Quote posters:** Today opens with today's poster (a new one at midnight IST), focus-mode breaks show a calm one, and every other page ends with one quiet line. ↻ shows another, ♡ saves it on this device. Real quotes are only used where the attribution is solid; the rest are Maayu's own lines.
* **Poster wall** (`/wall`): every poster, filterable by Keep going / Slow down / Craft / Saved.
* **Quiet room** (`/calm`, "Quiet" in the menu): an evening scene with drifting light (rain falls when the rain sound is on), a breathing guide (calm 4·6, box 4·4·4·4, 4·7·8), ambient sound, slowly changing calm posters, and **Let it go**: write what's weighing on you and watch it dissolve. It's never saved.

## Focus mode

Every open item on Today has **focus**. It opens just that task, full screen:

* **Pomodoro:** 25/5 (long break 15 after 4 blocks) or 50/10 (long break 20 after 3). Breaks start by themselves; the next focus block waits for you. Space starts/pauses (keyboard), the tab title shows the countdown, a soft chime (and a vibration on phones) marks each switch.
* **Ambient sound (optional):** rain, brown noise or soft noise, with a volume slider. It's generated in the browser (Web Audio), so there's nothing to download, no account and no ads, and it works offline.
* **Survives reloads:** the timer is stored per task in the browser, so closing the tab or locking the phone doesn't lose it.
* **Counts for real:** focused minutes are saved on the plan item. When you tick a new A2Z problem done after 5+ focused minutes, that becomes its "time taken", which feeds the learning-speed model (unless you already entered a time).
* **✓ Done with this task** ticks it on Today and offers the next open item.

## Deploy (Railway, for access from anywhere)

Maayu keeps everything in SQLite and stores notebook pictures on disk, so it needs a server with a
persistent disk. That's why it deploys to **Railway with a volume**, not Vercel: Vercel's filesystem
is wiped on every deploy and request, so the database and pictures would vanish. (Moving to Vercel would mean
switching Prisma to Postgres and adding a cloud driver in `src/lib/storage`. The code is set up for both,
but it isn't done.)

1. Push this folder to a **private** GitHub repo. `.env`, `prisma/*.db` and `uploads/` are gitignored; only `.env.example` is committed.
2. On railway.com: **New Project → Deploy from GitHub repo** → pick it. `railway.json` sets the build and the start command (`npm run start:prod`: apply migrations, run the seed, which is safe to re-run, then start).
3. In the service: **Settings → Volumes → Add volume**, mount path `/data`.
4. **Variables:**

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `file:/data/senior.db` |
   | `UPLOAD_DIR` | `/data/uploads` |
   | `APP_PASSWORD` | a long password. **Set this**: without it anyone with the URL sees your data and can use your AI keys. |
   | `CRON_SECRET` | a long random string |
   | `LEETCODE_HANDLE`, `CODEFORCES_HANDLE` | your handles |
   | `ANTHROPIC_API_KEY` and/or `GEMINI_API_KEY` | optional, see "AI" |

5. **Settings → Networking → Generate domain.** Open it, enter the password once per device (remembered 30 days; **Sign out** is on Profile).
6. **Scheduled sync** (every 6 h, plus Sunday's weekly review): in the GitHub repo add secrets `APP_URL` (the Railway URL) and `CRON_SECRET` (same value). `.github/workflows/sync.yml` then calls `/api/cron/sync`. You can also trigger it by hand from the Actions tab.

The deployed copy starts empty apart from the seed. The first sync marks everything LeetCode reports as solved; things you only did locally (manual ticks, notes, mocks) don't move over.

Railway bills by usage. A small always-on app like this usually fits its entry plan, but check current pricing there.

## Security notes

* Keys and handles live only in `.env` (or Railway variables). Never commit `.env` or paste keys into chats.
* No auto-registration for contests: that would need your login cookies. Register buttons link to the official pages.
* `LEETCODE_SESSION` is optional, read-only, and only for backfilling old solves locally. Don't set it on a deployed copy.
* Google sign-in uses the authorization-code flow with PKCE and a one-time state cookie. The ID token comes straight from Google's token endpoint over TLS; Maayu checks the issuer, audience, expiry, `email_verified` and that the email is in `ALLOWED_EMAIL`.
* With `APP_PASSWORD` or Google sign-in set, `src/proxy.ts` checks a signed, httpOnly cookie on every page, API route and server action. Only `/login`, the icons, and `/api/cron/sync` (which checks `CRON_SECRET`) are open. Wrong passwords are slowed down; changing the password signs every device out.
* Uploaded pictures: type checked from the file bytes, 8 MB max, served only by keys the app generated.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on :3000. |
| `npm test` | Unit tests: planner, roadmap, carry-over, spaced repetition, sync matching, contest analysis, tests calendar, mocks, focus timer, password lock. |
| `npm run lint` | ESLint. |
| `npm run build` / `npm start` | Production build / server. |
| `npm run start:prod` | What Railway runs: `prisma migrate deploy`, seed, `next start`. |
| `npm run db:seed` | Safe to re-run. Creates the profile only if missing and never touches your progress. |
| `npm run backup` | Makes today's backup now (see "Backups"). |
| `npm run sync` | Syncs LeetCode + Codeforces, auto-marks A2Z problems you solved, imports contests, analyzes finished ones. Same as **Sync now**. |
| `npm run reanalyze` | Re-runs the deterministic analysis on every contest you took part in (no AI). |
| `npm run a2z:fetch` | Fetches the **live** A2Z sheet, rewrites `data/a2z-sheet.json`, prints problems per step. Add `-- --check` to only compare. |
| `npm run links:verify` | Checks every resource link. Add `-- --a2z` to also check A2Z links and LeetCode slugs (fills in LeetCode difficulty). |


## AI

**Easiest: open AI in the menu (`/connect`), paste a free Gemini key from aistudio.google.com/apikey, press Test & connect.** Maayu tests it and saves it to `.env` on this laptop.

All AI calls go through `src/lib/ai/senior.ts`, with the same prompts and zod-validated JSON output on either provider:

* **Claude** (`ANTHROPIC_API_KEY`): model `claude-opus-5-5`, with Anthropic's server-side fallback if a request is declined.
* **Gemini** (`GEMINI_API_KEY`): model `gemini-4-hydrogen` by default (free tier), or set `GEMINI_MODEL`. Get a key at https://aistudio.google.com/apikey. A Gemini Pro app subscription doesn't include API access; the key is separate. On the free tier Google may use prompts to improve its products.

Claude is used when its key is set, otherwise Gemini. Set `AI_PROVIDER=gemini` to always use Gemini. If both keys are set and a Claude call fails (key revoked, no credits, outage), it retries on Gemini. With neither key every AI feature shows as off and the rest of the app works normally.

## Tracking (Phase 2)

**Sync.** LeetCode's public API shows your profile, solve counts per tag, the submission calendar, contest history and only your **latest 20** submissions. So:

- every sync auto-marks A2Z problems whose LeetCode slug you got accepted (it never overwrites anything you set by hand);
- older solves need either ticking on the sheet once, or the optional `LEETCODE_SESSION` in `.env` (your own cookie, read-only, used only to list solved problems);
- sync often (button, `npm run sync`, or `/api/cron/sync` with `Authorization: Bearer $CRON_SECRET`; when deployed, `.github/workflows/sync.yml` runs it every 6 h).

Codeforces needs your handle (Profile page or `CODEFORCES_HANDLE`). Without it you still get the Div 2/3/4 + Educational calendar.

**Contests.** Register buttons link to the official registration page (no auto-registration; that would need your login cookies). Reminders: **Add all to calendar** gives an `.ics` feed with alarms 24 h and 1 h before each contest. That fires on your phone even when the app is closed. Browser notifications also fire while the app is open in a tab.

**Post-contest analysis** is deterministic: time to each AC, wrong attempts and verdicts, topics of unsolved problems, comparison with earlier contests. Unsolved problems go to the upsolve queue for the next day, with editorial links. If `ANTHROPIC_API_KEY` is set, Maayu writes an honest Hinglish review on top.

**Revision sprint** (`/revise`): due reviews first, then solved-but-never-revised problems in sheet order. Approach from memory with a timer, then code, then recalled / partial / forgot. Forgot → 3 days, partial → 7, recalled → 21; two clean recalls at 21 days → mastered. Marking a problem "struggled" or "needed solution" on the sheet also brings it back in 3 days. Step tests: 2–3 unseen problems from a step, timed; unlocked once the step's solved problems are all revised once.

**Progress** (`/progress`): streak, activity calendar, A2Z per week and per step, weak topics (with the evidence for each), rating graph, readiness per company tier with what's dragging it down, and **Maayu's take**: an AI read of all of it.

## Planner (Phase 3)

**Today** (`/`): check in once a day. "What I did yesterday" comes prefilled from LeetCode/Codeforces and yesterday's plan, so you only confirm. Then hours, energy and blockers. You get a time-boxed checklist with a direct link on every item: upsolves, carried-over work, due revisions, new A2Z problems, a BarberBook task, a CS session. Tick items as you go. Solving a planned problem on LeetCode ticks it automatically on the next sync, and so does revising it on `/revise`. "change check-in" re-plans the rest of the day; ticked items stay.

* **Carry-over:** unfinished items move to tomorrow, ahead of new work. Anything carried 2+ days gets called out.
* **Bad day:** under 1 h or low energy → minimum viable day: one problem + 15 min of revision. That's it.
* **Contest days:** the contest goes first and the rest of the day is lighter. Upsolves land on the next day. If a blocker clashes, tick "can't make it" and it becomes a virtual contest.
* **Falling behind:** under 60% done across the last plans triggers a re-plan, and the plan says so plainly.

**Roadmap** (`/roadmap`): week by week to the season, built from what's actually left (sheet, revisions, CS syllabus, BarberBook tasks), your strengths and your hours. It re-plans every Sunday and when you fall behind, and shows a diff of what moved, was cut or came back. If it doesn't fit, it says so: the hours you'd need, what's being cut (low-priority steps first), and which steps you never reach at this pace. Each A2Z step can be set to *skim* (Medium/Hard only); step 1 starts on skim. Daily hours live on Profile.

**Diagnostic** (`/diagnostic`): 6 unseen A2Z problems (Binary Search, Sliding Window, Stack, Trees, Graphs, DP) on a 2-hour timer, plus a 12-question CS quiz with explanations. The result is your baseline (strong / ok / weak per pattern, % per CS subject), and the roadmap is rebuilt from it.

**BarberBook** (`/barberbook`): each resume claim is a milestone with a task checklist (the planner schedules these), interview questions, and a status. "Verified" requires a commit/PR link *and* an evidence link. Within 6 weeks of the season, unverified claims turn red.

All planning is deterministic code (`src/lib/planner/`: budgeting, carry-over, spaced repetition, calendar, cuts), and it's tested. Claude only writes the daily note (what went well and wrong yesterday, one fix, why this plan); it can't change the plan.

## Notebook (Phase 4)

`/notebook`: one note per algorithm or pattern, grouped by topic (A2Z steps, OOPs/DBMS/OS/CN/SQL/LLD, BarberBook, Amazon).

* **Write:** markdown with a write/preview toggle. Code blocks are syntax-highlighted (```cpp). Checklists and tables work. Ctrl+S saves, and Tab indents. New notes start from a template: when to use, idea, template, complexity, pitfalls.
* **Pictures:** handwritten notes, diagrams, whiteboard photos (PNG/JPEG/WebP/GIF, up to 8 MB; on a phone the button can open the camera). They're inserted into the note where your cursor is. Each has a caption, and pictures not placed in the text show in a gallery.
* **Tags and linked problems:** link the problems a pattern solves. On the DSA sheet every problem shows **note** (opens it) or **+ note** (starts one already linked, with the topic filled in).
* **Search:** words, "quoted phrases" and #tags. Every word must match somewhere: title, tags, topic, text or a linked problem's name. Results are ranked, with an excerpt.
* **Revise mode:** the top of `/notebook` lists notes for the topics in today's plan, least recently re-read first. "Mark re-read" counts it. With no plan, it lists notes you haven't re-read in 2+ weeks. Today also links there.

Pictures are stored through `src/lib/storage`: local disk (`uploads/`, gitignored) in dev, behind a small interface so cloud storage can replace it. Only keys it generated can be read, and file types are checked from the bytes.

## Mentor + tests (Phase 5)

**Maayu** (`/mentor`): a chat that knows your profile, progress, roadmap, learning speed, last 7 days of check-ins, BarberBook status, contests, test scores and notebook titles. That data snapshot (~1.5k tokens) is attached to your first message, and again once per day in long chats. It replies in Hinglish and gives hints before solutions, unless you ask for the full answer.
* **Web search:** Claude uses Anthropic's web search tool (up to 5 searches per reply); Gemini uses Google Search grounding. Sources are listed under each reply. **+ suggest for Resources** adds a link as pending on `/resources`; nothing is added until you approve it there.
* Chats are kept (past chats list, delete). Claude replies stream as they're written; Gemini replies arrive in one piece.
* Each web search is billed on top of tokens (Anthropic charges per 1,000 searches), so a search-heavy reply costs more than a plain one.

**Weekly review:** on Sunday, Today links to **Run this week's review** on `/progress`. It re-plans the roadmap from your real pace first (deterministic, with a diff), then Maayu writes the review: progress vs the roadmap, whether Amazon is on track and why, what slipped, what the re-plan changed, and next week's focus. When deployed, the cron runs it on its own on Sunday evenings (IST, after 6 pm).

**Learning-speed model** (`src/lib/planner/speed.ts`, deterministic). Per A2Z step it measures:
* time taken vs the expected time for the difficulty (Easy 15 / Medium 30 / Hard 45 min), and problems per hour
* first-attempt acceptance (from LeetCode submissions)
* hints or solutions used
* revision recall
* step, mixed and OA test results

With 5+ data points it rates the step WEAK / OK / STRONG, overriding the profile and diagnostic. With 3+ timed solves it sets a time factor (0.6×–1.8×), so the roadmap plans slow topics longer and compresses fast ones. See it on `/progress`.

**Tests** (`/tests`). The calendar shows the next 4 weeks:
* **Step tests:** on the Saturday of the roadmap week they're planned in.
* **Concept quizzes:** weekly for each CS subject you've started, and for BarberBook once a milestone is under way. A review quiz whenever wrong answers are due.
* **Mixed revision test:** every 2 weeks. Three problems across the topics you've covered, weighted to weak steps.
* **OA simulations:** weekly in the last 6 weeks before the season. Amazon-style runs on Saturdays: 2 coding problems in ~70 min, a work-style survey and a short work simulation. Bank/fintech runs on Sundays: 2 coding problems + CS MCQs + aptitude. Each sim's card links to Maayu to check the current format with web search.

Quiz and test details:
* **Quizzes:** MCQs are graded exactly. With an AI key, Maayu writes fresh questions, focused on what you've studied and got wrong before, and grades short answers. Without one, quizzes use the built-in bank and you grade short answers against the reference.
* **Spaced repetition:** wrong answers come back after 3 days, partial ones after 7, then 21, 21 and 45 days.
* **Coding sections:** you solve the problems on LeetCode and mark the result.
* **What results feed:** the learning-speed model, the roadmap's CS strengths, and readiness.

**Readiness** now uses real CS quiz accuracy (blended with the diagnostic until a subject has 10 answers) and a **Timed tests** component: recent step/mixed scores plus the latest OA simulation for that tier.

## Mocks + placement (Phase 6)

- **/mocks**: AI mock interviews (DSA, CS fundamentals, project deep-dive, behavioural/Amazon LPs, LLD, HR), streamed via `/api/mocks/[id]`. End one for a scorecard (problem solving, communication, code quality, CS depth), fixes, and a follow-up task that goes into the daily plan (one a day). Mocks with real people can be logged with a self-scorecard and need no AI key.
- **Cadence**: one every 2 weeks early, weekly from 8 weeks out, 2 a week from 6, 3 a week in the final month (every third with a real person), plus a tailored mock before each company interview. Mocks and company dates show on /tests and Today.
- **/placement**: company tracker (status, CGPA eligibility, OA/interview dates, notes), "Research with Maayu" (web search with sources), day-before checklists, resume check against BarberBook milestones (+ optional AI review), STAR stories with LP coverage, HR answers.
- Code: `src/lib/mocks/` (core, service, schedule), `src/lib/placement/`, `src/lib/ai/mock.ts`, `src/lib/ai/placement.ts`. Tests: `tests/phase6.test.ts`.

## How the A2Z import works

takeuforward.org embeds the full syllabus in the sheet page's server-component payload
(`sheet_syllabus`: compact `fields`/`rows`/`roots`). `src/lib/a2z/parse.ts` extracts it.
It resolves de-duplicated `$…` references and builds step → sub-step → item. Nothing is invented.
If the page format changes, the parser throws a clear error rather than guessing.

* **Problems** (`kind = PRACTICE`) are what the counts use. **Lessons** (theory videos/articles) are stored too but hidden by default.
* Practice links: every problem has a TUF practice page. 289 also link to LeetCode. The live sheet has no GFG links.
* Difficulty is TUF's own tier (`basic`/`core`/`pro`). LeetCode's Easy/Medium/Hard is filled in by `links:verify -- --a2z`.
* `src/lib/leetcode/aliases.ts` maps LeetCode problems that were renamed after the sheet linked them. Today that's one: `implement-strstr` → #28. This lets auto-sync match them.
* Problems you add yourself are `source = EXTRA` and never count toward the sheet.

## Folder structure

```
data/                   A2Z snapshot, seed data (profile, targets, BarberBook, resources), CS syllabus, quiz banks
prisma/                 schema.prisma (SQLite; Postgres-ready), migrations, seed.ts
scripts/                a2z-fetch, verify-links, sync, reanalyze
src/
  proxy.ts              optional password lock (APP_PASSWORD)
  app/                  routes: / (Today), /focus/[id], /mentor, /dsa, /revise, /tests, /mocks, /notebook,
                        /contests, /progress, /roadmap, /placement, /diagnostic, /barberbook, /resources,
                        /profile, /login, api/ (mentor + mock streams, ics, cron, files)
  components/Nav.tsx    top bar, phone menu, theme toggle
  lib/
    planner/            roadmap, daily plan, diagnostic, learning speed (pure, tested) + DB service
    sync/, contest/     LeetCode/Codeforces sync and contest analysis
    tests/              quizzes, spaced repetition, test calendar
    mocks/, placement/  mock cadence + scorecards, company tracker, checklists, resume check
    focus/              pomodoro (pure, tested), ambient sound (Web Audio)
    ai/                 every AI call (Claude or Gemini): senior.ts, mentor.ts, mock.ts, placement.ts
    notebook/, storage/ notes search/revise order; file storage interface + local-disk driver
    a2z/, leetcode/, links/, dsa/, mentor/, progress/
    auth.ts, db.ts, enums.ts, time.ts
tests/                  vitest
railway.json            Railway build/start config
.github/workflows/      scheduled sync for the deployed copy
```

## Notes

* Deterministic code does the budgeting, spaced repetition, calendars, carry-over and cuts. The AI only explains, reviews and writes questions, through zod-validated JSON, and can't change the plan.
* Enum-like columns are strings validated with zod (`src/lib/enums.ts`). JSON columns are strings. Both are portable between SQLite and Postgres.
* Pages read the DB at request time (`connection()` inside `<Suspense>`), as required by Next 16 Cache Components.
* Link statuses: **ok** (2xx); **check by hand** (403/429 bot-blocking, or a network block); **dead** (404/410/5xx, or no such domain).
