import {
  NotFoundError,
  ValidationError,
  createEndpointEntity,
  createProjectEntity,
  createScenarioEntity,
  normalizeSlug,
  requireNonEmptyText,
  type Endpoint,
  type Project,
  type ProjectExportBundle,
  type Scenario,
} from "@/core/domain";
import type { UseCaseDependencies } from "./types";

export interface CreateProjectInput {
  readonly slug: string;
  readonly name: string;
  readonly description?: string;
}

export interface UpdateProjectInput {
  readonly slug?: string;
  readonly name?: string;
  readonly description?: string;
}

export interface ImportProjectOptions {
  readonly slugOverride?: string;
  readonly nameOverride?: string;
}

export function createProjectUseCases(deps: UseCaseDependencies) {
  return {
    async createProject(input: CreateProjectInput): Promise<Project> {
      const entity = createProjectEntity({
        id: deps.idGenerator.generate(),
        slug: input.slug,
        name: input.name,
        description: input.description,
        now: deps.clock.now(),
      });
      return deps.storage.createProject(entity);
    },

    async listProjects(): Promise<Project[]> {
      return deps.storage.listProjects();
    },

    async getProjectById(projectId: string): Promise<Project> {
      const project = await deps.storage.findProjectById(projectId);
      if (!project) throw new NotFoundError("Project", projectId);
      return project;
    },

    async getProjectBySlug(slug: string): Promise<Project> {
      const normalized = normalizeSlug(slug);
      const project = await deps.storage.findProjectBySlug(normalized);
      if (!project) throw new NotFoundError("Project", normalized);
      return project;
    },

    async updateProject(
      projectId: string,
      input: UpdateProjectInput,
    ): Promise<Project> {
      const updated = await deps.storage.updateProject(projectId, {
        slug: input.slug !== undefined ? normalizeSlug(input.slug) : undefined,
        name:
          input.name !== undefined
            ? requireNonEmptyText(input.name, "name", 120)
            : undefined,
        description:
          input.description !== undefined
            ? input.description.trim()
            : undefined,
        updatedAt: deps.clock.now(),
      });
      if (!updated) throw new NotFoundError("Project", projectId);
      return updated;
    },

    async deleteProject(projectId: string): Promise<void> {
      const deleted = await deps.storage.deleteProject(projectId);
      if (!deleted) throw new NotFoundError("Project", projectId);
    },

    async exportProjectJson(projectId: string): Promise<ProjectExportBundle> {
      const bundle = await deps.storage.exportProjectBundle(projectId);
      if (!bundle) throw new NotFoundError("Project", projectId);
      return bundle;
    },

    async importProjectJson(
      bundle: ProjectExportBundle,
      options?: ImportProjectOptions,
    ): Promise<Project> {
      if (!bundle || bundle.version !== "1.0" || !bundle.project) {
        throw new ValidationError("Invalid project export bundle format", {
          field: "bundle",
        });
      }

      const now = deps.clock.now();
      const project = createProjectEntity({
        id: deps.idGenerator.generate(),
        slug: options?.slugOverride ?? bundle.project.slug,
        name: options?.nameOverride ?? bundle.project.name,
        description: bundle.project.description,
        now,
      });

      const endpoints: Endpoint[] = [];
      const scenarios: Scenario[] = [];

      for (const epInput of bundle.endpoints ?? []) {
        const endpointId = deps.idGenerator.generate();
        let activeScenarioId: string | null = null;

        for (const scInput of epInput.scenarios ?? []) {
          const scenario = createScenarioEntity({
            id: deps.idGenerator.generate(),
            endpointId,
            name: scInput.name,
            statusCode: scInput.statusCode,
            delayMs: scInput.delayMs,
            headers: scInput.headers,
            body: scInput.body,
            now,
          });
          scenarios.push(scenario);
          if (scInput.isActive) {
            activeScenarioId = scenario.id;
          }
        }

        const endpoint = createEndpointEntity({
          id: endpointId,
          projectId: project.id,
          method: epInput.method,
          pathPattern: epInput.pathPattern,
          name: epInput.name,
          enabled: epInput.enabled,
          activeScenarioId,
          now,
        });
        endpoints.push(endpoint);
      }

      return deps.storage.importProjectBundle({
        project,
        endpoints,
        scenarios,
      });
    },
  };
}
