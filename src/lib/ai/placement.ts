/** Company research: a web-searched note on a company's campus process, with sources. */
import { chatTurn, type Citation } from "./mentor";
import { AiUnavailableError, aiProvider, AI_OFF_HINT } from "./senior";

const SYSTEM = `You research company hiring processes for an Indian B.Tech student (Delhi Technological University, graduating batch) preparing for on-campus SDE placements.
Search the web (GeeksforGeeks interview experiences, LeetCode Discuss, Glassdoor, LinkedIn/Medium posts, college placement reports) for the company's most recent campus process for SDE/intern-to-FTE roles in India, preferring the last 1-2 seasons and DTU/NSUT/IIIT-Delhi experiences when they exist.

Write compact Markdown with exactly these sections:
## Eligibility & CTC
CGPA cutoff and branch eligibility if reported (say "not reported" otherwise), backlogs rule, typical CTC/base for freshers in India. Mark each figure with the season it's from.
## Online assessment
Platform, duration, sections, number and difficulty of coding questions, MCQ topics, anything unusual (work-style survey, debugging, SQL).
## Interview rounds
Each round in order: type (DSA / LLD / CS fundamentals / project / HR / hiring manager / bar raiser), length, what's emphasised.
## Frequently asked
8-12 concrete problems or question themes seen recently, with LeetCode names where known.
## How to prepare (for this student)
4-6 bullets, specific to this company.

Rules: only state what sources support; flag conflicting reports; don't invent numbers. If information is thin, say so. Keep it under 600 words. English only.`;

export async function researchCompany(name: string, role: string | null): Promise<{ notes: string; sources: Citation[]; model: string }> {
  if (!aiProvider()) throw new AiUnavailableError(`Research needs AI. ${AI_OFF_HINT}.`);
  const r = await chatTurn({ system: SYSTEM, webSearch: true, effort: "medium" }, [], `Company: ${name}\nRole: ${role || "SDE (software development engineer), new grad / campus"}\nToday: ${new Date().toISOString().slice(0, 10)}`, () => {});
  const seen = new Set<string>();
  const sources = r.citations.filter((c) => !seen.has(c.url) && seen.add(c.url)).slice(0, 12);
  return { notes: r.text.trim(), sources, model: r.model };
}
