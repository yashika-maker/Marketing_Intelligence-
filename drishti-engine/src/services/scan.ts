import * as cheerio from "cheerio";

// Website scanning for client onboarding: crawl a business's homepage and
// extract the raw material an AI profile generator needs (title, meta
// description, headings, body text). This is intentionally separate from
// the "web" source adapter (src/adapters/web.ts) — that one watches a page
// as an ongoing monitored source; this one is a one-shot onboarding scan.

const USER_AGENT = "DrishtiBot/1.0 (+https://layerforge.example/bot; MarketSutra intelligence layer)";
const FETCH_TIMEOUT_MS = 8_000;
const MAX_BYTES = 2_000_000;
const MAX_BODY_TEXT_CHARS = 6_000;
const MAX_HEADINGS = 12;

export class ScanError extends Error {
  constructor(
    message: string,
    readonly reason: "invalid_url" | "blocked_by_robots" | "unreachable" | "too_large" | "timeout",
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "ScanError";
  }
}

export interface ScanResult {
  url: string;
  title: string;
  metaDescription: string;
  headings: string[];
  bodyText: string;
}

function normalizeUrl(input: string): URL {
  const trimmed = input.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withProtocol);
  } catch {
    throw new ScanError(`"${input}" is not a valid URL.`, "invalid_url");
  }
}

/**
 * Minimal robots.txt check: honors a blanket "Disallow: /" for "*" or our
 * bot's user-agent token. Doesn't parse path-specific rules — this is a
 * courtesy check for the common "please don't crawl me at all" case, not a
 * full robots.txt implementation. Failure to fetch robots.txt is treated as
 * "no restriction" (most sites don't have one).
 */
async function isDisallowedByRobots(origin: string): Promise<boolean> {
  try {
    const res = await fetch(new URL("/robots.txt", origin), {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return false;

    const text = await res.text();
    const lines = text.split(/\r?\n/).map((l) => l.trim());

    let applicable = false;
    for (const line of lines) {
      const [rawKey, ...rest] = line.split(":");
      const key = rawKey?.toLowerCase().trim();
      const value = rest.join(":").trim();
      if (key === "user-agent") {
        applicable = value === "*" || value.toLowerCase() === "drishtibot";
      } else if (applicable && key === "disallow" && value === "/") {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function scanWebsite(rawUrl: string): Promise<ScanResult> {
  const url = normalizeUrl(rawUrl);

  if (await isDisallowedByRobots(url.origin)) {
    throw new ScanError(`${url.origin} disallows crawling via robots.txt.`, "blocked_by_robots");
  }

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    throw new ScanError(
      `Could not reach ${url.href}: ${(err as Error).message}`,
      isTimeout ? "timeout" : "unreachable",
      err
    );
  }

  if (!res.ok) {
    throw new ScanError(`${url.href} responded with HTTP ${res.status}.`, "unreachable");
  }

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > MAX_BYTES) {
    throw new ScanError(
      `Response from ${url.href} was too large (${buffer.byteLength} bytes).`,
      "too_large"
    );
  }

  const html = Buffer.from(buffer).toString("utf8");
  const $ = cheerio.load(html);
  $("script, style, noscript, nav, footer, svg").remove();

  const title = $("title").first().text().trim() || url.hostname;
  const metaDescription =
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[property="og:description"]').attr("content")?.trim() ||
    "";

  const headings = $("h1, h2")
    .map((_, el) => $(el).text().replace(/\s+/g, " ").trim())
    .get()
    .filter(Boolean)
    .slice(0, MAX_HEADINGS);

  const bodyText = $("body")
    .text()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_BODY_TEXT_CHARS);

  return {
    url: url.href,
    title,
    metaDescription,
    headings,
    bodyText,
  };
}
