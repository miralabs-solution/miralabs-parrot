export interface BuildCurlOptions {
  readonly baseUrl: string;
  readonly projectSlug: string;
  readonly method: string;
  readonly path: string;
  readonly query?: string;
  readonly headers?: Record<string, string>;
  readonly scenarioOverride?: string;
  readonly body?: string;
}

export interface TemplateSnippet {
  readonly label: string;
  readonly token: string;
}

export const TEMPLATE_SNIPPETS: readonly TemplateSnippet[] = [
  { label: "params.id", token: "{{params.id}}" },
  { label: "query.page", token: "{{query.page}}" },
  { label: "body.name", token: "{{body.name}}" },
  { label: "headers.x-request-id", token: "{{headers.x-request-id}}" },
  { label: "Thai Name", token: "{{faker.th.person.fullName}}" },
  { label: "EN Name", token: "{{faker.en.person.fullName}}" },
  { label: "Email", token: "{{faker.internet.email}}" },
  { label: "UUID", token: "{{faker.string.uuid}}" },
  { label: "Int", token: "{{faker.number.int}}" },
];

function shellEscapeSingle(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function buildCurlCommand(options: BuildCurlOptions): string {
  const cleanBase = options.baseUrl.replace(/\/+$/, "");
  const cleanPath = options.path.startsWith("/")
    ? options.path
    : `/${options.path}`;
  const cleanQuery = (options.query ?? "").replace(/^\?/, "").trim();
  const fullUrl = `${cleanBase}/m/${options.projectSlug}${cleanPath}${
    cleanQuery ? `?${cleanQuery}` : ""
  }`;

  const parts: string[] = [
    "curl",
    "-X",
    options.method.toUpperCase(),
    shellEscapeSingle(fullUrl),
  ];

  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.scenarioOverride && options.scenarioOverride.trim().length > 0) {
    headers["x-mock-scenario"] = options.scenarioOverride.trim();
  }

  for (const [key, value] of Object.entries(headers)) {
    if (key.trim().length === 0) continue;
    parts.push("-H", shellEscapeSingle(`${key.trim()}: ${value}`));
  }

  const upperMethod = options.method.toUpperCase();
  if (
    options.body &&
    options.body.length > 0 &&
    upperMethod !== "GET" &&
    upperMethod !== "HEAD"
  ) {
    parts.push("-d", shellEscapeSingle(options.body));
  }

  return parts.join(" ");
}

export function parseKeyValueLines(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colonIdx = trimmed.indexOf(":");
    if (colonIdx <= 0) continue;
    const key = trimmed.slice(0, colonIdx).trim();
    const value = trimmed.slice(colonIdx + 1).trim();
    if (key.length > 0) {
      result[key] = value;
    }
  }
  return result;
}

export function formatKeyValueLines(record: Record<string, string>): string {
  return Object.entries(record)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
}

export function fillSamplePathParams(pathPattern: string): string {
  return pathPattern
    .split("/")
    .map((segment) => {
      if (segment === "*") return "sample/path";
      if (segment.startsWith(":") && segment.length > 1) {
        return `sample-${segment.slice(1)}`;
      }
      return segment;
    })
    .join("/");
}

export function prettyPrintBody(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}
