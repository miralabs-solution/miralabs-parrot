import {
  NotFoundError,
  createScenarioEntity,
  requireNonEmptyText,
  validateDelayMs,
  validateStatusCode,
  type Scenario,
} from "@/core/domain";
import type { UseCaseDependencies } from "./types";

export interface CreateScenarioInput {
  readonly endpointId: string;
  readonly name: string;
  readonly statusCode: number;
  readonly delayMs?: number;
  readonly headers?: Record<string, string>;
  readonly body?: string;
}

export interface UpdateScenarioInput {
  readonly name?: string;
  readonly statusCode?: number;
  readonly delayMs?: number;
  readonly headers?: Record<string, string>;
  readonly body?: string;
}

export function createScenarioUseCases(deps: UseCaseDependencies) {
  return {
    async createScenario(input: CreateScenarioInput): Promise<Scenario> {
      const endpoint = await deps.storage.findEndpointById(input.endpointId);
      if (!endpoint) throw new NotFoundError("Endpoint", input.endpointId);

      const now = deps.clock.now();
      const scenario = createScenarioEntity({
        id: deps.idGenerator.generate(),
        endpointId: endpoint.id,
        name: input.name,
        statusCode: input.statusCode,
        delayMs: input.delayMs,
        headers: input.headers,
        body: input.body,
        now,
      });

      const created = await deps.storage.createScenario(scenario);

      // Auto-activate the first scenario created for an endpoint
      if (endpoint.activeScenarioId === null) {
        await deps.storage.updateEndpoint(endpoint.id, {
          activeScenarioId: created.id,
          updatedAt: now,
        });
      }

      return created;
    },

    async listScenarios(endpointId: string): Promise<Scenario[]> {
      const endpoint = await deps.storage.findEndpointById(endpointId);
      if (!endpoint) throw new NotFoundError("Endpoint", endpointId);
      return deps.storage.listScenariosByEndpoint(endpointId);
    },

    async getScenarioById(scenarioId: string): Promise<Scenario> {
      const scenario = await deps.storage.findScenarioById(scenarioId);
      if (!scenario) throw new NotFoundError("Scenario", scenarioId);
      return scenario;
    },

    async updateScenario(
      scenarioId: string,
      input: UpdateScenarioInput,
    ): Promise<Scenario> {
      const updated = await deps.storage.updateScenario(scenarioId, {
        name:
          input.name !== undefined
            ? requireNonEmptyText(input.name, "name", 120)
            : undefined,
        statusCode:
          input.statusCode !== undefined
            ? validateStatusCode(input.statusCode)
            : undefined,
        delayMs:
          input.delayMs !== undefined
            ? validateDelayMs(input.delayMs)
            : undefined,
        headers: input.headers,
        body: input.body,
        updatedAt: deps.clock.now(),
      });
      if (!updated) throw new NotFoundError("Scenario", scenarioId);
      return updated;
    },

    async deleteScenario(scenarioId: string): Promise<void> {
      const deleted = await deps.storage.deleteScenario(scenarioId);
      if (!deleted) throw new NotFoundError("Scenario", scenarioId);
    },
  };
}
