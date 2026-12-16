/** Set or remove KEY="value" lines in a .env file's text, keeping everything else as it is. */
export function setEnvVar(text: string, key: string, value: string | null): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const re = new RegExp(`^\\s*${key}\\s*=`);
  const kept = lines.filter((l) => !re.test(l));
  if (value !== null) {
    while (kept.length && kept[kept.length - 1].trim() === "") kept.pop();
    kept.push(`${key}="${value.replace(/["\\\n\r]/g, "")}"`);
  }
  return kept.join("\n").replace(/\n*$/, "\n");
}

/** Looks like a usable API key: one token, sane length, no quotes or spaces. */
export function plausibleKey(k: string): boolean {
  return /^[A-Za-z0-9_\-.]{20,200}$/.test(k);
}
