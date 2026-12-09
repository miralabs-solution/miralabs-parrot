import {
  type HttpMethod,
  normalizeHttpMethod,
  normalizePathPattern,
  normalizeSlug,
  requireNonEmptyText,
  validateDelayMs,
  validateStatusCode,
} from "./validators";

export interface Project {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface Endpoint {
  readonly id: string;
  readonly projectId: string;
  readonly method: HttpMethod;
  readonly pathPattern: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly activeScenarioId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface Scenario {
  readonly id: string;
  readonly endpointId: string;
  readonly name: string;
  readonly statusCode: number;
  readonly delayMs: number;
  readonly headers: Record<string, string>;
  readonly body: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface RequestLog {
  readonly id: string;
  readonly projectId: string;
  readonly endpointId: string | null;
  readonly scenarioId: string | null;
  readonly method: HttpMethod;
  readonly path: string;
  readonly query: Record<string, string>;
  readonly headers: Record<string, string>;
  readonly body: string | null;
  readonly responseStatus: number;
  readonly responseBody: string;
  readonly durationMs: number;
  readonly matched: boolean;
  readonly createdAt: Date;
}

export interface ExportedScenario {
  readonly name: string;
  readonly statusCode: number;
  readonly delayMs: number;
  readonly headers: Record<string, string>;
  readonly body: string;
  readonly isActive: boolean;
}

export interface ExportedEndpoint {
  readonly method: HttpMethod;
  readonly pathPattern: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly scenarios: readonly ExportedScenario[];
}

export interface ProjectExportBundle {
  readonly version: "1.0";
  readonly exportedAt: string;
  readonly project: {
    readonly slug: string;
    readonly name: string;
    readonly description: string;
  };
  readonly endpoints: readonly ExportedEndpoint[];
}

export interface CreateProjectEntityInput {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description?: string;
  readonly now: Date;
}

export function createProjectEntity(input: CreateProjectEntityInput): Project {
  return {
    id: requireNonEmptyText(input.id, "id", 128),
    slug: normalizeSlug(input.slug),
    name: requireNonEmptyText(input.name, "name", 120),
    description: (input.description ?? "").trim(),
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export interface CreateEndpointEntityInput {
  readonly id: string;
  readonly projectId: string;
  readonly method: string;
  readonly pathPattern: string;
  readonly name: string;
  readonly enabled?: boolean;
  readonly activeScenarioId?: string | null;
  readonly now: Date;
}

export function createEndpointEntity(
  input: CreateEndpointEntityInput,
): Endpoint {
  return {
    id: requireNonEmptyText(input.id, "id", 128),
    projectId: requireNonEmptyText(input.projectId, "projectId", 128),
    method: normalizeHttpMethod(input.method),
    pathPattern: normalizePathPattern(input.pathPattern),
    name: requireNonEmptyText(input.name, "name", 160),
    enabled: input.enabled ?? true,
    activeScenarioId: input.activeScenarioId ?? null,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export interface CreateScenarioEntityInput {
  readonly id: string;
  readonly endpointId: string;
  readonly name: string;
  readonly statusCode: number;
  readonly delayMs?: number;
  readonly headers?: Record<string, string>;
  readonly body?: string;
  readonly now: Date;
}

export function createScenarioEntity(
  input: CreateScenarioEntityInput,
): Scenario {
  return {
    id: requireNonEmptyText(input.id, "id", 128),
    endpointId: requireNonEmptyText(input.endpointId, "endpointId", 128),
    name: requireNonEmptyText(input.name, "name", 120),
    statusCode: validateStatusCode(input.statusCode),
    delayMs: validateDelayMs(input.delayMs ?? 0),
    headers: { ...(input.headers ?? { "content-type": "application/json" }) },
    body: input.body ?? "",
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export interface CreateRequestLogEntityInput {
  readonly id: string;
  readonly projectId: string;
  readonly endpointId?: string | null;
  readonly scenarioId?: string | null;
  readonly method: string;
  readonly path: string;
  readonly query?: Record<string, string>;
  readonly headers?: Record<string, string>;
  readonly body?: string | null;
  readonly responseStatus: number;
  readonly responseBody: string;
  readonly durationMs: number;
  readonly matched: boolean;
  readonly now: Date;
}

export function createRequestLogEntity(
  input: CreateRequestLogEntityInput,
): RequestLog {
  return {
    id: requireNonEmptyText(input.id, "id", 128),
    projectId: requireNonEmptyText(input.projectId, "projectId", 128),
    endpointId: input.endpointId ?? null,
    scenarioId: input.scenarioId ?? null,
    method: normalizeHttpMethod(input.method),
    path: normalizePathPattern(input.path),
    query: { ...(input.query ?? {}) },
    headers: { ...(input.headers ?? {}) },
    body: input.body ?? null,
    responseStatus: validateStatusCode(input.responseStatus),
    responseBody: input.responseBody,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    matched: input.matched,
    createdAt: input.now,
  };
}
