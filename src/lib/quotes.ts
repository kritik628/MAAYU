/**
 * Quote posters. Real quotes only where the attribution is solid (with the source);
 * the rest are Jaanu's own lines, written for this prep.
 *
 * mood: "calm" (slow down), "push" (keep going), "craft" (how good engineers work).
 */
export type Mood = "calm" | "push" | "craft";
export interface Quote {
  text: string;
  by: string;
  source?: string;
  mood: Mood;
}

export const QUOTES: Quote[] = [
  { text: "While we are postponing, life speeds by.", by: "Seneca", source: "Letters to Lucilius, 1", mood: "push" },
  { text: "We suffer more often in imagination than in reality.", by: "Seneca", source: "Letters to Lucilius, 13", mood: "calm" },
  { text: "It is not that we have a short time to live, but that we waste a lot of it.", by: "Seneca", source: "On the Shortness of Life", mood: "push" },
  { text: "First say to yourself what you would be; and then do what you have to do.", by: "Epictetus", source: "Discourses, 3.23", mood: "push" },
  { text: "What stands in the way becomes the way.", by: "Marcus Aurelius", source: "Meditations, 5.20", mood: "calm" },
  { text: "A journey of a thousand miles begins with a single step.", by: "Lao Tzu", source: "Tao Te Ching, 64", mood: "calm" },
  { text: "You have a right to your work, but never to its fruits.", by: "Bhagavad Gita", source: "2.47", mood: "calm" },
  { text: "Arise, awake, and stop not till the goal is reached.", by: "Swami Vivekananda", mood: "push" },
  { text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", by: "Will Durant", source: "on Aristotle", mood: "push" },
  { text: "You do not rise to the level of your goals. You fall to the level of your systems.", by: "James Clear", source: "Atomic Habits", mood: "push" },
  { text: "How we spend our days is, of course, how we spend our lives.", by: "Annie Dillard", source: "The Writing Life", mood: "calm" },
  { text: "Be so good they can't ignore you.", by: "Steve Martin", mood: "push" },
  { text: "Breathing in, I calm body and mind. Breathing out, I smile.", by: "Thich Nhat Hanh", source: "Being Peace", mood: "calm" },
  { text: "Talk is cheap. Show me the code.", by: "Linus Torvalds", mood: "craft" },
  { text: "Simplicity is prerequisite for reliability.", by: "Edsger W. Dijkstra", mood: "craft" },
  { text: "Make it work, make it right, make it fast.", by: "Kent Beck", mood: "craft" },

  { text: "Ek problem roz. Bas. Interview mein yehi problems tumhare saath baithenge.", by: "Jaanu", mood: "push" },
  { text: "Consistency beats intensity. Every single season.", by: "Jaanu", mood: "push" },
  { text: "A bad day still counts if you showed up for fifteen minutes.", by: "Jaanu", mood: "calm" },
  { text: "Thak gaye ho toh rest karo. Quit mat karo.", by: "Jaanu", mood: "calm" },
  { text: "Jo aaj revise kiya, wahi interview mein yaad aayega.", by: "Jaanu", mood: "craft" },
  { text: "Revision is where solved problems actually become yours.", by: "Jaanu", mood: "craft" },
  { text: "The interviewer doesn't care how many you've seen. Only what you can redo.", by: "Jaanu", mood: "craft" },
  { text: "Stuck for 40 minutes is learning. Refusing the hint after that is ego.", by: "Jaanu", mood: "craft" },
  { text: "Mocks feel awful so the real one doesn't.", by: "Jaanu", mood: "push" },
  { text: "Rejections in placement season are data, not verdicts.", by: "Jaanu", mood: "calm" },
  { text: "Don't compare your chapter three to someone's LinkedIn post.", by: "Jaanu", mood: "calm" },
  { text: "Your resume makes promises. BarberBook is where you keep them.", by: "Jaanu", mood: "craft" },
  { text: "Sleep is part of the prep.", by: "Jaanu", mood: "calm" },
  { text: "Close the tabs. One task. Twenty-five minutes.", by: "Jaanu", mood: "push" },
  { text: "Say your approach out loud before you type. That's half the interview.", by: "Jaanu", mood: "craft" },
  { text: "Slow is smooth. Smooth is fast.", by: "Jaanu", mood: "calm" },
];

/** Days since epoch in IST: the same poster all day, a new one at midnight. */
export function istDayNumber(ms: number): number {
  return Math.floor((ms + 5.5 * 3600e3) / 86400e3);
}

/** Spread consecutive days across the list (step coprime with its length) so neighbours differ. */
export function quoteIndexForDay(day: number, n = QUOTES.length): number {
  const step = 7; // coprime with 32
  return (((day * step) % n) + n) % n;
}

export function indicesFor(mood?: Mood): number[] {
  return QUOTES.map((q, i) => (!mood || q.mood === mood ? i : -1)).filter((i) => i >= 0);
}

/** Another index from the pool, never the current one. `r` in [0,1). */
export function nextIndex(current: number, pool: number[], r: number): number {
  const others = pool.filter((i) => i !== current);
  if (!others.length) return current;
  return others[Math.floor(r * others.length) % others.length];
}
