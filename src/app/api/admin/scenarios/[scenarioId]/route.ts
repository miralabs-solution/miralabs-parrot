import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { UpdateScenarioInput } from "@/core/use-cases";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ scenarioId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { scenarioId } = await context.params;
    const scenario = await getContainer().useCases.getScenarioById(scenarioId);
    return NextResponse.json(scenario);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { scenarioId } = await context.params;
    const body = await parseJsonBody<UpdateScenarioInput>(request);
    const updated = await getContainer().useCases.updateScenario(
      scenarioId,
      body,
    );
    return NextResponse.json(updated);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { scenarioId } = await context.params;
    await getContainer().useCases.deleteScenario(scenarioId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError(error);
  }
}
