/**
 * Thin wrapper around the public iFixit API (v2.0).
 * Docs: https://www.ifixit.com/api/2.0/doc/
 * No auth token is required for public read endpoints (search, guide detail).
 */

const IFIXIT_BASE = "https://www.ifixit.com/api/2.0";
const TIMEOUT_MS = 8000;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export type IfixitGuideSummary = {
  guideid: number | null;
  title: string | null;
  device: string | null;
  difficulty: string | null;
};

/** Search iFixit's guide database for guides relevant to `query`. */
export async function ifixitSearch(
  query: string,
  limit = 3,
): Promise<IfixitGuideSummary[]> {
  try {
    const url = `${IFIXIT_BASE}/search/${encodeURIComponent(query)}?limit=${limit}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Array<Record<string, any>> };
    const guides = (data.results ?? []).filter((x) => x.dataType === "guide");
    return guides.map((g) => ({
      guideid: g.guideid ?? g.id ?? null,
      title: g.title ?? null,
      device: g.device ?? null,
      difficulty:
        typeof g.difficulty === "object" && g.difficulty !== null
          ? (g.difficulty.name ?? null)
          : (g.difficulty ?? null),
    }));
  } catch (err) {
    console.error("[ifixit] search failed:", err);
    return [];
  }
}

export type IfixitGuideDetail = {
  guideid: number;
  title: string | null;
  difficulty: string | null;
  time_required: string | null;
  url: string | null;
  steps: string[];
};

/** Fetch full step-by-step content for a specific iFixit guide by ID. */
export async function ifixitGuideDetail(
  guideid: number,
): Promise<IfixitGuideDetail | null> {
  try {
    const res = await fetchWithTimeout(`${IFIXIT_BASE}/guides/${guideid}`);
    if (!res.ok) return null;
    const guide = (await res.json()) as Record<string, any>;

    const steps: string[] = [];
    for (const step of guide.steps ?? []) {
      const text = (step.lines ?? [])
        .map((line: Record<string, any>) => line.text_raw ?? "")
        .join(" ")
        .trim();
      if (text) steps.push(text);
    }

    const difficulty =
      typeof guide.difficulty === "object" && guide.difficulty !== null
        ? (guide.difficulty.name ?? null)
        : (guide.difficulty ?? null);

    return {
      guideid,
      title: guide.title ?? null,
      difficulty,
      time_required: guide.time_required ?? null,
      url: guide.url ?? null,
      steps,
    };
  } catch (err) {
    console.error("[ifixit] guide detail failed:", err);
    return null;
  }
}
