import { NextResponse } from "next/server";
import { handleRouteError, parseJsonBody } from "@/app/_lib/http";
import type { CreateProjectInput } from "@/core/use-cases";
import { getContainer } from "@/infrastructure/container";

export async function GET() {
  try {
    const projects = await getContainer().useCases.listProjects();
    return NextResponse.json(projects);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody<CreateProjectInput>(request);
    const project = await getContainer().useCases.createProject(body);
    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
