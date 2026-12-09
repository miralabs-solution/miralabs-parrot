export interface PathMatchResult {
  readonly matched: true;
  readonly params: Record<string, string>;
}

export interface BestPathMatch<T> {
  readonly item: T;
  readonly params: Record<string, string>;
}

export interface PathMatcherPort {
  match(pattern: string, path: string): PathMatchResult | null;
  findBestMatch<T extends { readonly pathPattern: string }>(
    candidates: readonly T[],
    path: string,
  ): BestPathMatch<T> | null;
}
