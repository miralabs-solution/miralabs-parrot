import {
  NotFoundError,
  ValidationError,
  createEndpointEntity,
  normalizeHttpMethod,
  normalizePathPattern,
  requireNonEmptyText,
  type Endpoint,
} from "@/core/domain";
import type { UseCaseDependencies } from "./types";

export interface CreateEndpointInput {
  readonly projectId: string;
  readonly method: string;
  readonly pathPattern: string;
  readonly name: string;
  readonly enabled?: boolean;
}

export interface UpdateEndpointInput {
  readonly method?: string;
  readonly pathPattern?: string;
  readonly name?: string;
  readonly enabled?: boolean;
}

export function createEndpointUseCases(deps: UseCaseDependencies) {
  return {
    async createEndpoint(input: CreateEndpointInput): Promise<Endpoint> {
      const project = await deps.storage.findProjectById(input.projectId);
      if (!project) throw new NotFoundError("Project", input.projectId);

      const endpoint = createEndpointEntity({
        id: deps.idGenerator.generate(),
        projectId: project.id,
        method: input.method,
        pathPattern: input.pathPattern,
        name: input.name,
        enabled: input.enabled,
        now: deps.clock.now(),
      });
      return deps.storage.createEndpoint(endpoint);
    },

    async listEndpoints(projectId: string): Promise<Endpoint[]> {
      const project = await deps.storage.findProjectById(projectId);
      if (!project) throw new NotFoundError("Project", projectId);
      return deps.storage.listEndpointsByProject(projectId);
    },

    async getEndpointById(endpointId: string): Promise<Endpoint> {
      const endpoint = await deps.storage.findEndpointById(endpointId);
      if (!endpoint) throw new NotFoundError("Endpoint", endpointId);
      return endpoint;
    },

    async updateEndpoint(
      endpointId: string,
      input: UpdateEndpointInput,
    ): Promise<Endpoint> {
      const updated = await deps.storage.updateEndpoint(endpointId, {
        method:
          input.method !== undefined
            ? normalizeHttpMethod(input.method)
            : undefined,
        pathPattern:
          input.pathPattern !== undefined
            ? normalizePathPattern(input.pathPattern)
            : undefined,
        name:
          input.name !== undefined
            ? requireNonEmptyText(input.name, "name", 160)
            : undefined,
        enabled: input.enabled,
        updatedAt: deps.clock.now(),
      });
      if (!updated) throw new NotFoundError("Endpoint", endpointId);
      return updated;
    },

    async deleteEndpoint(endpointId: string): Promise<void> {
      const deleted = await deps.storage.deleteEndpoint(endpointId);
      if (!deleted) throw new NotFoundError("Endpoint", endpointId);
    },

    async setActiveScenario(
      endpointId: string,
      scenarioId: string | null,
    ): Promise<Endpoint> {
      const endpoint = await deps.storage.findEndpointById(endpointId);
      if (!endpoint) throw new NotFoundError("Endpoint", endpointId);

      if (scenarioId !== null) {
        const scenario = await deps.storage.findScenarioById(scenarioId);
        if (!scenario) throw new NotFoundError("Scenario", scenarioId);
        if (scenario.endpointId !== endpointId) {
          throw new ValidationError(
            "Scenario does not belong to the specified endpoint",
            { endpointId, scenarioId },
          );
        }
      }

      const updated = await deps.storage.updateEndpoint(endpointId, {
        activeScenarioId: scenarioId,
        updatedAt: deps.clock.now(),
      });
      if (!updated) throw new NotFoundError("Endpoint", endpointId);
      return updated;
    },
  };
}
