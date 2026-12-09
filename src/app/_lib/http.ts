import { NextResponse } from "next/server";
import {
  ConflictError,
  DomainError,
  NotFoundError,
  ValidationError,
} from "@/core/domain";
import { getContainer } from "@/infrastructure/container";

export function handleRouteError(error: unknown): NextResponse {
  if (error instanceof ValidationError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: 400 },
    );
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: 404 },
    );
  }
  if (error instanceof ConflictError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: 409 },
    );
  }
  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: 400 },
    );
  }

  console.error("[parrot-api-error]", error);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Internal server error" } },
    { status: 500 },
  );
}

export async function parseJsonBody<T>(request: Request): Promise<T> {
  const raw = await request.text();
  if (raw.trim().length === 0) {
    return {} as T;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }
}

export function extractHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  return headers;
}

export function extractQueryParams(request: Request): Record<string, string> {
  const url = new URL(request.url);
  const query: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });
  return query;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function executeMockRoute(
  request: Request,
  projectSlug: string,
  pathSegments?: string[],
): Promise<NextResponse> {
  try {
    const method = request.method.toUpperCase();
    const path =
      pathSegments && pathSegments.length > 0
        ? `/${pathSegments.join("/")}`
        : "/";
    const headers = extractHeaders(request);
    const query = extractQueryParams(request);
    const body =
      method === "GET" || method === "HEAD"
        ? null
        : (await request.text()) || null;

    const { useCases } = getContainer();
    const result = await useCases.handleMockRequest({
      projectSlug,
      method,
      path,
      query,
      headers,
      body,
    });

    if (result.delayMs > 0) {
      await sleep(result.delayMs);
    }

    const responseHeaders = new Headers(result.headers);
    responseHeaders.set("x-parrot-matched", String(result.matched));
    responseHeaders.set("x-parrot-log-id", result.logId);

    const isNullBodyStatus =
      result.statusCode === 204 ||
      result.statusCode === 304 ||
      method === "HEAD";

    return new NextResponse(isNullBodyStatus ? null : result.body, {
      status: result.statusCode,
      headers: responseHeaders,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
