import { NextResponse } from "next/server";
import { handleRouteError } from "@/app/_lib/http";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const bundle = await getContainer().useCases.exportProjectJson(projectId);
    return NextResponse.json(bundle);
  } catch (error) {
    return handleRouteError(error);
  }
}
