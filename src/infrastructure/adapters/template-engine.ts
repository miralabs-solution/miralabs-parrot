import { fakerEN, fakerTH, type Faker } from "@faker-js/faker";
import type { TemplateContext, TemplateEnginePort } from "@/core/ports";

const TOKEN_REGEX = /\{\{\s*([^{}]+?)\s*\}\}/g;

const ALLOWED_FAKER_MODULES = new Set<string>([
  "person",
  "internet",
  "location",
  "phone",
  "company",
  "commerce",
  "finance",
  "date",
  "string",
  "number",
  "lorem",
  "datatype",
  "image",
  "color",
  "word",
]);

function stringifyValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  return JSON.stringify(value);
}

function parseBody(body: unknown): unknown {
  if (typeof body !== "string") return body;
  const trimmed = body.trim();
  if (trimmed.length === 0) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return body;
  }
}

function getNestedValue(source: unknown, pathSegments: readonly string[]): unknown {
  let current: unknown = source;
  for (const segment of pathSegments) {
    if (current === null || current === undefined) return undefined;

    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) {
        return undefined;
      }
      current = current[index];
    } else if (typeof current === "object") {
      const record = current as Record<string, unknown>;
      if (!Object.prototype.hasOwnProperty.call(record, segment)) {
        return undefined;
      }
      current = record[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

function getHeaderCaseInsensitive(
  headers: Record<string, string>,
  key: string,
): string | undefined {
  const lowerKey = key.toLowerCase();
  for (const [headerKey, headerValue] of Object.entries(headers)) {
    if (headerKey.toLowerCase() === lowerKey) {
      return headerValue;
    }
  }
  return undefined;
}

function resolveFakerExpression(segments: readonly string[]): string | undefined {
  let fakerInstance: Faker = fakerEN;
  let offset = 0;

  if (segments[0] === "th") {
    fakerInstance = fakerTH;
    offset = 1;
  } else if (segments[0] === "en") {
    fakerInstance = fakerEN;
    offset = 1;
  }

  const moduleName = segments[offset];
  const methodName = segments[offset + 1];

  if (
    !moduleName ||
    !methodName ||
    segments.length !== offset + 2 ||
    !ALLOWED_FAKER_MODULES.has(moduleName)
  ) {
    return undefined;
  }

  const fakerModule = (
    fakerInstance as unknown as Record<string, Record<string, unknown>>
  )[moduleName];
  if (!fakerModule || !Object.prototype.hasOwnProperty.call(fakerModule, methodName)) {
    return undefined;
  }

  const fn = fakerModule[methodName];
  if (typeof fn !== "function") return undefined;

  try {
    const result = (fn as () => unknown).call(fakerModule);
    if (result === undefined || result === null) return undefined;
    return stringifyValue(result);
  } catch {
    return undefined;
  }
}

export class TemplateEngineAdapter implements TemplateEnginePort {
  render(template: string, context: TemplateContext): string {
    if (!template.includes("{{")) return template;

    const parsedBody = parseBody(context.body);

    return template.replace(TOKEN_REGEX, (fullMatch, rawExpr: string) => {
      const expression = rawExpr.trim();
      const [root, ...rest] = expression.split(".");
      if (!root || rest.length === 0) return fullMatch;

      if (root === "params") {
        const key = rest.join(".");
        const value = context.params[key];
        return value !== undefined ? value : fullMatch;
      }

      if (root === "query") {
        const key = rest.join(".");
        const value = context.query[key];
        return value !== undefined ? value : fullMatch;
      }

      if (root === "headers") {
        const key = rest.join(".");
        const value = getHeaderCaseInsensitive(context.headers, key);
        return value !== undefined ? value : fullMatch;
      }

      if (root === "body") {
        const value = getNestedValue(parsedBody, rest);
        return value !== undefined && value !== null
          ? stringifyValue(value)
          : fullMatch;
      }

      if (root === "faker") {
        const value = resolveFakerExpression(rest);
        return value !== undefined ? value : fullMatch;
      }

      return fullMatch;
    });
  }

  renderHeaders(
    headers: Record<string, string>,
    context: TemplateContext,
  ): Record<string, string> {
    const rendered: Record<string, string> = {};
    for (const [key, value] of Object.entries(headers)) {
      rendered[key] = this.render(value, context);
    }
    return rendered;
  }
}
