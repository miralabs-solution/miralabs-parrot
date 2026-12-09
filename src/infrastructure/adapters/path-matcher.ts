import type {
  BestPathMatch,
  PathMatcherPort,
  PathMatchResult,
} from "@/core/ports";

function normalizeSegmentPath(rawPath: string): string[] {
  const withoutQuery = rawPath.split("?")[0]?.split("#")[0] ?? "";
  const trimmed = withoutQuery.trim().replace(/\/{2,}/g, "/");
  const stripped = trimmed.replace(/^\/+|\/+$/g, "");
  if (stripped.length === 0) return [];
  return stripped.split("/");
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Computes a deterministic specificity score for route ranking.
 * Static segments rank highest, followed by :param segments, followed by catch-all *.
 */
function scorePattern(pattern: string): number {
  const segments = normalizeSegmentPath(pattern);
  if (segments.length === 0) return 100;

  let score = 0;
  let hasWildcard = false;

  for (const segment of segments) {
    if (segment === "*") {
      hasWildcard = true;
      score += 1;
    } else if (segment.startsWith(":")) {
      score += 10;
    } else {
      score += 100;
    }
  }

  // Exact-length routes always outrank catch-all wildcards of equal prefix weight.
  return hasWildcard ? score : score + 1000;
}

export class PathMatcherAdapter implements PathMatcherPort {
  match(pattern: string, path: string): PathMatchResult | null {
    const patternSegments = normalizeSegmentPath(pattern);
    const pathSegments = normalizeSegmentPath(path);
    const params: Record<string, string> = {};

    let i = 0;
    for (; i < patternSegments.length; i++) {
      const patternSeg = patternSegments[i];
      if (patternSeg === undefined) break;

      if (patternSeg === "*") {
        const rest = pathSegments.slice(i).map(safeDecodeURIComponent).join("/");
        params["*"] = rest;
        return { matched: true, params };
      }

      const pathSeg = pathSegments[i];
      if (pathSeg === undefined) {
        return null;
      }

      if (patternSeg.startsWith(":")) {
        const paramName = patternSeg.slice(1);
        if (paramName.length === 0) return null;
        params[paramName] = safeDecodeURIComponent(pathSeg);
      } else if (patternSeg !== pathSeg) {
        return null;
      }
    }

    if (i !== pathSegments.length) {
      return null;
    }

    return { matched: true, params };
  }

  findBestMatch<T extends { readonly pathPattern: string }>(
    candidates: readonly T[],
    path: string,
  ): BestPathMatch<T> | null {
    let best: { item: T; params: Record<string, string>; score: number } | null =
      null;

    for (const candidate of candidates) {
      const result = this.match(candidate.pathPattern, path);
      if (!result) continue;

      const score = scorePattern(candidate.pathPattern);
      if (!best || score > best.score) {
        best = { item: candidate, params: result.params, score };
      }
    }

    if (!best) return null;
    return { item: best.item, params: best.params };
  }
}
