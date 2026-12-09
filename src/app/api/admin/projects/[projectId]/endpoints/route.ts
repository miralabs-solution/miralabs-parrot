import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { CreateEndpointInput } from "@/core/use-cases";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const endpoints = await getContainer().useCases.listEndpoints(projectId);
    return NextResponse.json(endpoints);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { projectId } = await context.params;
    const body =
      await parseJsonBody<Omit<CreateEndpointInput, "projectId">>(request);
    const endpoint = await getContainer().useCases.createEndpoint({
      ...body,
      projectId,
    });
    return NextResponse.json(endpoint, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
