import { afterEach, describe, expect, it } from "vitest";
import { PRESETS, advance, initial, mmss, pause, remaining, reset, start, takeMinutes, tick } from "@/lib/focus/pomodoro";

const S = PRESETS["25/5"];
const MIN = 60_000;

describe("pomodoro", () => {
  it("counts down from 25:00 and pauses exactly", () => {
    let t = start(initial(S), 0);
    expect(mmss(remaining(t, 0))).toBe("25:00");
    expect(mmss(remaining(t, 10 * MIN))).toBe("15:00");
    t = pause(t, 10 * MIN);
    expect(t.running).toBe(false);
    expect(remaining(t, 99 * MIN)).toBe(15 * MIN); // paused time doesn't move
    expect(t.unloggedMs).toBe(10 * MIN);
  });

  it("a finished focus block starts the break by itself and counts the full block", () => {
    const t = start(initial(S), 0);
    const r = tick(t, S, 25 * MIN + 500);
    expect(r.ended).toBe("WORK");
    expect(r.state.phase).toBe("SHORT");
    expect(r.state.running).toBe(true);
    expect(r.state.done).toBe(1);
    expect(r.state.unloggedMs).toBe(25 * MIN); // not the extra 500 ms past the end
  });

  it("after the break, the next focus block waits for you", () => {
    let t = advance(start(initial(S), 0), S, 25 * MIN);
    const r = tick(t, S, 30 * MIN);
    expect(r.ended).toBe("SHORT");
    t = r.state;
    expect(t.phase).toBe("WORK");
    expect(t.running).toBe(false);
    expect(remaining(t, 31 * MIN)).toBe(25 * MIN);
  });

  it("every 4th block earns a long break (3rd on 50/10)", () => {
    let t = initial(S);
    for (let i = 0; i < 3; i++) t = advance(advance(t, S, 0), S, 0);
    expect(advance(t, S, 0).phase).toBe("LONG");
    const L = PRESETS["50/10"];
    let u = initial(L);
    for (let i = 0; i < 2; i++) u = advance(advance(u, L, 0), L, 0);
    expect(advance(u, L, 0).phase).toBe("LONG");
  });

  it("break time is never logged as focus", () => {
    let t = advance(start(initial(S), 0), S, 25 * MIN); // 25 min logged-pending, now on break
    t = pause(t, 28 * MIN);
    expect(t.unloggedMs).toBe(25 * MIN);
  });

  it("logs whole minutes and keeps the remainder; reset keeps unlogged work", () => {
    let t = pause(start(initial(S), 0), 7.5 * MIN);
    const a = takeMinutes(t);
    expect(a.minutes).toBe(7);
    expect(a.state.unloggedMs).toBe(0.5 * MIN);
    t = reset(start(a.state, 100 * MIN), S, 103 * MIN);
    expect(t.phase).toBe("WORK");
    expect(t.running).toBe(false);
    expect(t.unloggedMs).toBe(3.5 * MIN);
  });
});

describe("password lock", () => {
  const prev = process.env.APP_PASSWORD;
  afterEach(() => {
    if (prev === undefined) delete process.env.APP_PASSWORD;
    else process.env.APP_PASSWORD = prev;
  });

  it("is off without APP_PASSWORD: every session is valid", async () => {
    delete process.env.APP_PASSWORD;
    const a = await import("@/lib/auth");
    expect(a.authEnabled()).toBe(false);
    expect(a.validSession(undefined)).toBe(true);
    expect(a.passwordMatches("")).toBe(false);
  });

  it("accepts only the right password and the signed cookie", async () => {
    process.env.APP_PASSWORD = "correct horse";
    const a = await import("@/lib/auth");
    expect(a.passwordMatches("correct horse")).toBe(true);
    expect(a.passwordMatches("correct hors")).toBe(false);
    const token = a.sessionToken();
    expect(token).not.toContain("correct");
    expect(a.validSession(token)).toBe(true);
    expect(a.validSession(undefined)).toBe(false);
    expect(a.validSession(token.slice(1) + "0")).toBe(false);
    process.env.APP_PASSWORD = "changed";
    expect(a.validSession(token)).toBe(false); // changing the password signs everyone out
  });

  it("only redirects to same-site paths after login", async () => {
    const { safeNext } = await import("@/lib/auth");
    expect(safeNext("/dsa?x=1")).toBe("/dsa?x=1");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});

describe("quote posters", () => {
  it("shows one poster all day in IST and a different one tomorrow", async () => {
    const { istDayNumber, quoteIndexForDay, QUOTES } = await import("@/lib/quotes");
    const morning = Date.parse("2026-12-17T00:30:00+05:30");
    const night = Date.parse("2026-12-17T23:50:00+05:30");
    expect(istDayNumber(morning)).toBe(istDayNumber(night));
    const d = istDayNumber(morning);
    const seen = new Set(Array.from({ length: QUOTES.length }, (_, k) => quoteIndexForDay(d + k)));
    expect(seen.size).toBe(QUOTES.length); // cycles through every poster before repeating
    expect(quoteIndexForDay(d)).not.toBe(quoteIndexForDay(d + 1));
  });

  it("'another one' never returns the same poster and stays in the mood", async () => {
    const { indicesFor, nextIndex, QUOTES } = await import("@/lib/quotes");
    const calm = indicesFor("calm");
    for (const r of [0, 0.3, 0.99]) {
      const n = nextIndex(calm[0], calm, r);
      expect(n).not.toBe(calm[0]);
      expect(QUOTES[n].mood).toBe("calm");
    }
    expect(QUOTES.every((q) => q.text.split(" ").length <= 20)).toBe(true);
  });
});

describe("breathing guide", () => {
  it("follows the 4-in / 6-out pattern and loops", async () => {
    const { breathAt } = await import("@/app/calm/room");
    const steps = [{ kind: "in" as const, s: 4 }, { kind: "out" as const, s: 6 }];
    expect(breathAt(steps, 0)).toMatchObject({ kind: "in", left: 4, cycles: 0 });
    expect(breathAt(steps, 3.9).scale).toBeGreaterThan(0.95);
    expect(breathAt(steps, 4.1)).toMatchObject({ kind: "out", left: 6 });
    expect(breathAt(steps, 9.9).scale).toBeLessThan(0.6);
    expect(breathAt(steps, 21)).toMatchObject({ kind: "in", cycles: 2 });
  });

  it("holds full after breathing in and empty after breathing out", async () => {
    const { breathAt } = await import("@/app/calm/room");
    const box = [{ kind: "in" as const, s: 4 }, { kind: "hold" as const, s: 4 }, { kind: "out" as const, s: 4 }, { kind: "hold" as const, s: 4 }];
    expect(breathAt(box, 5).scale).toBe(1);
    expect(breathAt(box, 13).scale).toBeCloseTo(0.55);
  });
});
