import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ endpointId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { endpointId } = await context.params;
    const body = await parseJsonBody<{ scenarioId?: string | null }>(request);
    const updated = await getContainer().useCases.setActiveScenario(
      endpointId,
      body.scenarioId ?? null,
    );
    return NextResponse.json(updated);
  } catch (error) {
    return handleRouteError(error);
  }
}
