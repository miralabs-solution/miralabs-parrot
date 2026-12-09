import { NextResponse } from "next/server";
import { handleRouteError } from "@/app/_lib/http";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const url = new URL(request.url);
    const limitParam = url.searchParams.get("limit");
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const limit =
      parsedLimit && Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 200)
        : undefined;

    const logs = await getContainer().useCases.listRequestLogs(projectId, {
      limit,
    });
    return NextResponse.json(logs);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const deleted = await getContainer().useCases.clearRequestLogs(projectId);
    return NextResponse.json({ deleted });
  } catch (error) {
    return handleRouteError(error);
  }
}
