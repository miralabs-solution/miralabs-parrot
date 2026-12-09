import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { CreateEndpointFromLogOptions } from "@/core/use-cases";
import { getContainer } from "@/infrastructure/container";

type RouteContext = { params: Promise<{ logId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { logId } = await context.params;
    const options =
      await parseJsonBody<CreateEndpointFromLogOptions>(request);
    const result = await getContainer().useCases.createEndpointFromLog(
      logId,
      options,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
