import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { CreateScenarioInput } from "@/core/use-cases";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ endpointId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { endpointId } = await context.params;
    const scenarios = await getContainer().useCases.listScenarios(endpointId);
    return NextResponse.json(scenarios);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { endpointId } = await context.params;
    const body =
      await parseJsonBody<Omit<CreateScenarioInput, "endpointId">>(request);
    const scenario = await getContainer().useCases.createScenario({
      ...body,
      endpointId,
    });
    return NextResponse.json(scenario, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
