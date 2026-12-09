import type {
  Endpoint,
  HttpMethod,
  Project,
  ProjectExportBundle,
  RequestLog,
  Scenario,
} from "@/core/domain";

export interface UpdateProjectPatch {
  readonly slug?: string;
  readonly name?: string;
  readonly description?: string;
  readonly updatedAt: Date;
}

export interface UpdateEndpointPatch {
  readonly method?: HttpMethod;
  readonly pathPattern?: string;
  readonly name?: string;
  readonly enabled?: boolean;
  readonly activeScenarioId?: string | null;
  readonly updatedAt: Date;
}

export interface UpdateScenarioPatch {
  readonly name?: string;
  readonly statusCode?: number;
  readonly delayMs?: number;
  readonly headers?: Record<string, string>;
  readonly body?: string;
  readonly updatedAt: Date;
}

export interface ListRequestLogsOptions {
  readonly limit?: number;
}

export interface ImportProjectBundleInput {
  readonly project: Project;
  readonly endpoints: readonly Endpoint[];
  readonly scenarios: readonly Scenario[];
}

export interface StoragePort {
  // Projects
  createProject(project: Project): Promise<Project>;
  findProjectById(id: string): Promise<Project | null>;
  findProjectBySlug(slug: string): Promise<Project | null>;
  listProjects(): Promise<Project[]>;
  updateProject(id: string, patch: UpdateProjectPatch): Promise<Project | null>;
  deleteProject(id: string): Promise<boolean>;

  // Endpoints
  createEndpoint(endpoint: Endpoint): Promise<Endpoint>;
  findEndpointById(id: string): Promise<Endpoint | null>;
  listEndpointsByProject(projectId: string): Promise<Endpoint[]>;
  updateEndpoint(
    id: string,
    patch: UpdateEndpointPatch,
  ): Promise<Endpoint | null>;
  deleteEndpoint(id: string): Promise<boolean>;

  // Scenarios
  createScenario(scenario: Scenario): Promise<Scenario>;
  findScenarioById(id: string): Promise<Scenario | null>;
  listScenariosByEndpoint(endpointId: string): Promise<Scenario[]>;
  updateScenario(
    id: string,
    patch: UpdateScenarioPatch,
  ): Promise<Scenario | null>;
  deleteScenario(id: string): Promise<boolean>;

  // Request Logs
  createRequestLog(log: RequestLog): Promise<RequestLog>;
  findRequestLogById(id: string): Promise<RequestLog | null>;
  listRequestLogsByProject(
    projectId: string,
    options?: ListRequestLogsOptions,
  ): Promise<RequestLog[]>;
  clearRequestLogsByProject(projectId: string): Promise<number>;

  // Export / Import
  exportProjectBundle(projectId: string): Promise<ProjectExportBundle | null>;
  importProjectBundle(input: ImportProjectBundleInput): Promise<Project>;
}
