// Update check against the project's GitHub releases. No UI here, so it can be tested.

export const RELEASES_API = "https://api.github.com/repos/ejsoler/pseudora/releases/latest";
export const RELEASES_PAGE = "https://github.com/ejsoler/pseudora/releases/latest";

export interface ReleaseInfo {
  version: string;
  name: string;
  notes: string;
  url: string;
}

/** "v0.1.1" → [0, 1, 1]. Anything after "-" or "+" (pre-release, build) is ignored. */
export function parseVersion(v: string): number[] {
  return v
    .trim()
    .replace(/^v/i, "")
    .split(/[-+]/)[0]
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
}

/** Negative when a < b, 0 when equal, positive when a > b. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Reads the GitHub "latest release" answer. Drafts and pre-releases are never "latest". */
export function parseRelease(data: unknown): ReleaseInfo {
  const r = data as { tag_name?: unknown; name?: unknown; body?: unknown; html_url?: unknown };
  if (!r || typeof r.tag_name !== "string") throw new Error("Unexpected answer from GitHub.");
  const version = r.tag_name.replace(/^v/i, "");
  return {
    version,
    name: typeof r.name === "string" && r.name ? r.name : `Pseudora ${version}`,
    notes: typeof r.body === "string" ? r.body : "",
    url: typeof r.html_url === "string" && r.html_url.startsWith("https://github.com/") ? r.html_url : RELEASES_PAGE,
  };
}

export async function fetchLatestRelease(fetchFn: typeof fetch = fetch): Promise<ReleaseInfo> {
  const res = await fetchFn(RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}.`);
  return parseRelease(await res.json());
}

/**
 * What's new, as plain text for the Updates window: the release notes without the page's download and
 * install sections (the window handles those), without Markdown marks and without tables.
 */
export function releaseNotesText(md: string): string {
  const lines = md.replace(/\r/g, "").split("\n");
  const cut = lines.findIndex((l) => /^#{1,4}\s*(download|install|requirements|getting started|first launch)/i.test(l));
  const text = (cut > 0 ? lines.slice(0, cut) : lines)
    .join("\n")
    .replace(/\*\*|`/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/^\|.*\|$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > 1200 ? text.slice(0, 1200).trimEnd() + "…" : text;
}
