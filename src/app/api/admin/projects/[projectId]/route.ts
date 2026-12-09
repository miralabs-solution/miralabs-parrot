import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { UpdateProjectInput } from "@/core/use-cases";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const project = await getContainer().useCases.getProjectById(projectId);
    return NextResponse.json(project);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const body = await parseJsonBody<UpdateProjectInput>(request);
    const updated = await getContainer().useCases.updateProject(projectId, body);
    return NextResponse.json(updated);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    await getContainer().useCases.deleteProject(projectId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError(error);
  }
}
