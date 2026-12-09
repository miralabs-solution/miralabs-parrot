import { executeMockRoute } from "@/app/_lib/http";

type RouteContext = { params: Promise<{ projectSlug: string }> };

async function handler(request: Request, context: RouteContext) {
  const { projectSlug } = await context.params;
  return executeMockRoute(request, projectSlug, []);
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const OPTIONS = handler;
export const HEAD = handler;
