import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { UpdateEndpointInput } from "@/core/use-cases";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ endpointId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { endpointId } = await context.params;
    const endpoint = await getContainer().useCases.getEndpointById(endpointId);
    return NextResponse.json(endpoint);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { endpointId } = await context.params;
    const body = await parseJsonBody<UpdateEndpointInput>(request);
    const updated = await getContainer().useCases.updateEndpoint(
      endpointId,
      body,
    );
    return NextResponse.json(updated);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { endpointId } = await context.params;
    await getContainer().useCases.deleteEndpoint(endpointId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError(error);
  }
}
