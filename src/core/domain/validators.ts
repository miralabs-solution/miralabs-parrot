import { ValidationError } from "./errors";

export const HTTP_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
  "HEAD",
] as const;

export type HttpMethod = (typeof HTTP_METHODS)[number];

export const MAX_DELAY_MS = 30_000;

const HTTP_METHOD_SET = new Set<string>(HTTP_METHODS);
const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])$/;

export function requireNonEmptyText(
  value: string,
  field: string,
  maxLength = 200,
): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`${field} must not be empty`, { field });
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(
      `${field} must be at most ${maxLength} characters`,
      { field, maxLength },
    );
  }
  return trimmed;
}

export function normalizeSlug(raw: string): string {
  const normalized = raw.trim().toLowerCase().replace(/_/g, "-");
  if (!SLUG_REGEX.test(normalized)) {
    throw new ValidationError(
      "Slug must be 2-64 characters of lowercase letters, numbers, or hyphens and cannot start or end with a hyphen",
      { field: "slug", value: raw },
    );
  }
  return normalized;
}

export function normalizeHttpMethod(raw: string): HttpMethod {
  const upper = raw.trim().toUpperCase();
  if (!HTTP_METHOD_SET.has(upper)) {
    throw new ValidationError(`Unsupported HTTP method: "${raw}"`, {
      field: "method",
      allowed: HTTP_METHODS,
    });
  }
  return upper as HttpMethod;
}

export function normalizePathPattern(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new ValidationError("Path pattern must not be empty", {
      field: "pathPattern",
    });
  }
  if (/\s/.test(trimmed)) {
    throw new ValidationError("Path pattern must not contain whitespace", {
      field: "pathPattern",
    });
  }
  if (trimmed.includes("?") || trimmed.includes("#")) {
    throw new ValidationError(
      "Path pattern must not contain query strings or hash fragments",
      { field: "pathPattern" },
    );
  }

  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const collapsed = withLeadingSlash.replace(/\/{2,}/g, "/");
  if (collapsed.length > 1 && collapsed.endsWith("/")) {
    return collapsed.slice(0, -1);
  }
  return collapsed;
}

export function validateStatusCode(statusCode: number): number {
  if (!Number.isInteger(statusCode) || statusCode < 100 || statusCode > 599) {
    throw new ValidationError(
      "Status code must be an integer between 100 and 599",
      { field: "statusCode", value: statusCode },
    );
  }
  return statusCode;
}

export function validateDelayMs(delayMs: number): number {
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > MAX_DELAY_MS) {
    throw new ValidationError(
      `Delay must be an integer between 0 and ${MAX_DELAY_MS} ms`,
      { field: "delayMs", value: delayMs },
    );
  }
  return delayMs;
}
