export type LinkStatus = "OK" | "DEAD" | "FLAGGED";

export interface LinkCheck {
  url: string;
  status: LinkStatus;
  httpStatus: number | null;
  note: string | null;
}

/**
 * Classify an HTTP result.
 * - 2xx: OK
 * - 401/403/429/503 from bot protection (Cloudflare etc.): FLAGGED — the page
 *   probably exists but couldn't be confirmed automatically; open it by hand.
 * - 404/410, other 4xx/5xx, network errors: DEAD
 */
export function classify(httpStatus: number | null, error?: string): LinkStatus {
  if (httpStatus === null) return error ? "DEAD" : "FLAGGED";
  if (httpStatus >= 200 && httpStatus < 300) return "OK";
  if ([401, 403, 429, 503].includes(httpStatus)) return "FLAGGED";
  return "DEAD";
}

export async function checkLink(url: string, timeoutMs = 15000): Promise<LinkCheck> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8",
      },
    });
    res.body?.cancel().catch(() => {});
    const status = classify(res.status);
    const moved = res.url && new URL(res.url).host !== new URL(url).host ? `redirects to ${res.url}` : null;
    return { url, status, httpStatus: res.status, note: status === "FLAGGED" ? "blocked automated check — verify by hand" : moved };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string; message?: string } };
    const code = err.cause?.code ?? (err.name === "AbortError" ? "TIMEOUT" : undefined);
    const msg = `${code ?? err.message}${err.cause?.message ? `: ${err.cause.message}` : ""}`;
    // Domain doesn't exist → dead. Anything else at connection level (TLS mismatch,
    // refused, timeout) is often a local network/ISP block → flag for a manual look.
    const status: LinkStatus = code === "ENOTFOUND" ? "DEAD" : "FLAGGED";
    return { url, status, httpStatus: null, note: status === "FLAGGED" ? `couldn't connect from this network (${msg})` : msg };
  } finally {
    clearTimeout(t);
  }
}

/** Check many links with limited concurrency. */
export async function checkLinks(urls: string[], concurrency = 6): Promise<LinkCheck[]> {
  const out: LinkCheck[] = new Array(urls.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, urls.length) }, async () => {
      while (i < urls.length) {
        const idx = i++;
        out[idx] = await checkLink(urls[idx]);
      }
    }),
  );
  return out;
}
