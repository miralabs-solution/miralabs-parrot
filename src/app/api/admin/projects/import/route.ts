import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { ProjectExportBundle } from "@/core/domain";
import { getContainer } from "@/infrastructure/container";

interface ImportBody {
  bundle?: ProjectExportBundle;
  slugOverride?: string;
  nameOverride?: string;
}

export async function POST(request: Request) {
  try {
    const payload = await parseJsonBody<ImportBody & Partial<ProjectExportBundle>>(
      request,
    );
    const bundle = (payload.bundle ?? payload) as ProjectExportBundle;
    const project = await getContainer().useCases.importProjectJson(bundle, {
      slugOverride: payload.slugOverride,
      nameOverride: payload.nameOverride,
    });
    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
