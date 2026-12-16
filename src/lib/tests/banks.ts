/**
 * Question banks for the non-coding OA sections. Written for this app (not copied from any real OA).
 * Every item is an MCQ: `answer` is the index of the best option; `why` explains it.
 */
export interface BankItem {
  id: string;
  q: string;
  options: string[];
  answer: number;
  why: string;
}

/** Amazon-style work style: pick the statement more like you. Scored against Leadership Principles. */
export const WORK_STYLE: BankItem[] = [
  { id: "ws1", q: "Which is more like you?", options: ["I ship a good-enough version and improve it from real feedback.", "I wait until a feature is complete before anyone sees it."], answer: 0, why: "Bias for Action: calculated risk and fast iteration beat waiting for perfect." },
  { id: "ws2", q: "Which is more like you?", options: ["When a teammate's bug breaks my feature, I tell my lead it isn't my problem.", "When something breaks in my area, I fix it or chase it to a fix, even if I didn't cause it."], answer: 1, why: "Ownership: leaders never say 'that's not my job'." },
  { id: "ws3", q: "Which is more like you?", options: ["I start from what the customer needs and work backwards.", "I start from what's technically interesting and find a use for it."], answer: 0, why: "Customer Obsession: start with the customer and work backwards." },
  { id: "ws4", q: "Which is more like you?", options: ["If I disagree with a decision, I keep quiet to avoid friction.", "If I disagree, I say so with data; once it's decided, I commit fully."], answer: 1, why: "Have Backbone; Disagree and Commit." },
  { id: "ws5", q: "Which is more like you?", options: ["I dig into the logs and numbers myself before I trust a summary.", "I rely on the summary; details are someone else's job."], answer: 0, why: "Dive Deep: leaders stay connected to the details and audit often." },
  { id: "ws6", q: "Which is more like you?", options: ["When I make a mistake, I point it out early and explain the fix.", "When I make a mistake, I fix it quietly so nobody notices."], answer: 0, why: "Earn Trust: be vocally self-critical." },
  { id: "ws7", q: "Which is more like you?", options: ["I'd rather finish fewer things to a high bar.", "I'd rather finish many things, even if some are sloppy."], answer: 0, why: "Insist on the Highest Standards (balanced with Deliver Results)." },
  { id: "ws8", q: "Which is more like you?", options: ["If a deadline is at risk, I flag it early and propose a reduced scope.", "If a deadline is at risk, I keep going and hope to make it."], answer: 0, why: "Deliver Results + Earn Trust: surface risk early with options." },
  { id: "ws9", q: "Which is more like you?", options: ["I find a simpler way to do things even when the old way works.", "If the current way works, I don't touch it."], answer: 0, why: "Invent and Simplify." },
  { id: "ws10", q: "Which is more like you?", options: ["I learn new tools on my own when the work needs them.", "I wait for training before using a new tool."], answer: 0, why: "Learn and Be Curious." },
  { id: "ws11", q: "Which is more like you?", options: ["I spend money and time as if they were my own.", "If budget is approved, I use all of it."], answer: 0, why: "Frugality: accomplish more with less." },
  { id: "ws12", q: "Which is more like you?", options: ["I often have to make decisions with incomplete information.", "I avoid deciding until I have all the information."], answer: 0, why: "Are Right, A Lot + Bias for Action: many decisions are reversible." },
];

/** Amazon-style work simulation: a day as an SDE. Pick the best action. */
export const WORK_SIM: BankItem[] = [
  { id: "sim1", q: "Your service's error rate jumps right after your deploy. Your on-call teammate is asleep. What first?", options: ["Investigate the root cause for an hour before acting", "Roll back the deploy, then investigate", "Post in the team channel and wait", "Disable alarms to stop the noise"], answer: 1, why: "Mitigate first (roll back), then root-cause. Customers come first." },
  { id: "sim2", q: "A PM asks for a feature by Friday. You estimate it needs two weeks. Best response?", options: ["Say yes and work overnight", "Say no", "Explain the estimate and offer a smaller version that ships Friday", "Escalate to your manager without talking to the PM"], answer: 2, why: "Deliver results by negotiating scope with data, not heroics or a flat no." },
  { id: "sim3", q: "A code review comment on your PR asks for a large refactor unrelated to your change. You:", options: ["Do the refactor in this PR", "Ignore the comment", "Agree it's worth doing, ship this PR, and open a ticket for the refactor", "Ask your manager to overrule the reviewer"], answer: 2, why: "Keep changes focused; capture the improvement so it isn't lost." },
  { id: "sim4", q: "Two customers report a bug you can't reproduce. You:", options: ["Close it as 'cannot reproduce'", "Ask for logs, request IDs and steps, and add logging around the suspect path", "Wait for more reports", "Rewrite the module"], answer: 1, why: "Dive Deep: get data, add observability." },
  { id: "sim5", q: "You find a cheaper design that cuts infra cost 40% but needs a week of work. Your sprint is full. You:", options: ["Do it secretly in your free time", "Drop it", "Write a one-page proposal with the numbers and raise it at sprint planning", "Start it now and delay sprint work"], answer: 2, why: "Frugality + Invent and Simplify, done transparently with data." },
  { id: "sim6", q: "Your teammate is stuck on a task blocking your work and hasn't asked for help. You:", options: ["Wait; it's their task", "Offer to pair for 30 minutes", "Complain to the manager", "Reassign the task to yourself"], answer: 1, why: "Ownership and helping the team deliver, respectfully." },
  { id: "sim7", q: "You're asked to pick between two databases. Benchmarks are mixed. You:", options: ["Pick the one you know", "Run a small test on your actual workload, write down trade-offs, decide, and note it's reversible", "Ask the team to vote", "Delay until a perfect benchmark exists"], answer: 1, why: "Decide with relevant data; reversible decisions shouldn't stall." },
  { id: "sim8", q: "A senior engineer's design has a scaling flaw you're fairly sure about. You:", options: ["Stay silent; they're senior", "Raise it in the review with a concrete example and numbers", "Tell other juniors", "Build your own version"], answer: 1, why: "Have Backbone: disagree respectfully with evidence." },
];

/** Bank/fintech aptitude: quant + logical. */
export const APTITUDE: BankItem[] = [
  { id: "ap1", q: "A sum doubles in 8 years at simple interest. The rate per annum is:", options: ["8%", "10%", "12.5%", "15%"], answer: 2, why: "Interest = principal in 8 years → 100/8 = 12.5%." },
  { id: "ap2", q: "A train 150 m long passes a pole in 10 s. Its speed in km/h:", options: ["15", "45", "54", "60"], answer: 2, why: "15 m/s × 18/5 = 54 km/h." },
  { id: "ap3", q: "A can do a job in 12 days, B in 18. Together they finish in:", options: ["6 days", "7.2 days", "7.5 days", "9 days"], answer: 1, why: "1/12 + 1/18 = 5/36 → 36/5 = 7.2 days." },
  { id: "ap4", q: "Price up 25%, then down 20%. Net change:", options: ["+5%", "0%", "-5%", "+2%"], answer: 1, why: "1.25 × 0.8 = 1.00." },
  { id: "ap5", q: "Next in the series: 2, 6, 12, 20, 30, ?", options: ["40", "42", "44", "36"], answer: 1, why: "Differences 4, 6, 8, 10, 12 → 42 (n(n+1))." },
  { id: "ap6", q: "How many ways to arrange the letters of LEVEL?", options: ["120", "60", "30", "20"], answer: 2, why: "5!/(2!·2!) = 30." },
  { id: "ap7", q: "Two dice are rolled. P(sum = 7):", options: ["1/12", "1/6", "5/36", "7/36"], answer: 1, why: "6 favourable of 36." },
  { id: "ap8", q: "All bankers are graduates. Some graduates are coders. Which follows?", options: ["Some bankers are coders", "All coders are graduates", "Neither follows", "Both follow"], answer: 2, why: "Nothing links bankers to coders; 'all coders are graduates' isn't given." },
  { id: "ap9", q: "Compound interest on ₹10,000 at 10% p.a. for 2 years:", options: ["₹2,000", "₹2,100", "₹2,200", "₹1,900"], answer: 1, why: "10000 × 1.21 − 10000 = 2100." },
  { id: "ap10", q: "Ratio of A:B = 3:5 and B:C = 4:7. A:C =", options: ["12:35", "3:7", "15:28", "12:28"], answer: 0, why: "A:B:C = 12:20:35." },
  { id: "ap11", q: "A clock shows 3:15. Angle between the hands:", options: ["0°", "7.5°", "15°", "22.5°"], answer: 1, why: "Hour hand at 97.5°, minute at 90°." },
  { id: "ap12", q: "Average of 5 numbers is 20. One is removed; average becomes 18. Removed number:", options: ["24", "26", "28", "30"], answer: 2, why: "100 − 72 = 28." },
  { id: "ap13", q: "If CODE is written as DPEF, then BANK is:", options: ["CBOL", "CBOM", "DBOL", "CBNL"], answer: 0, why: "Each letter +1." },
  { id: "ap14", q: "A shopkeeper marks 40% above cost and gives a 25% discount. Profit:", options: ["5%", "10%", "15%", "0%"], answer: 0, why: "1.4 × 0.75 = 1.05." },
];

/** Deterministic seeded shuffle, then take n: the same seed gives the same set, different seeds differ. */
export function pickFrom<T>(bank: T[], n: number, seed: number): T[] {
  const a = [...bank];
  let x = (seed * 2654435761) >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.min(n, a.length));
}
