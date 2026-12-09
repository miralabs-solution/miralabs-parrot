import {
  NotFoundError,
  createEndpointEntity,
  createScenarioEntity,
  type Endpoint,
  type RequestLog,
  type Scenario,
} from "@/core/domain";
import type { ListRequestLogsOptions } from "@/core/ports";
import type { UseCaseDependencies } from "./types";

export interface CreateEndpointFromLogOptions {
  readonly name?: string;
  readonly pathPattern?: string;
  readonly statusCode?: number;
  readonly body?: string;
}

export interface CreateEndpointFromLogResult {
  readonly endpoint: Endpoint;
  readonly scenario: Scenario;
}

export function createRequestLogUseCases(deps: UseCaseDependencies) {
  return {
    async listRequestLogs(
      projectId: string,
      options?: ListRequestLogsOptions,
    ): Promise<RequestLog[]> {
      const project = await deps.storage.findProjectById(projectId);
      if (!project) throw new NotFoundError("Project", projectId);
      return deps.storage.listRequestLogsByProject(projectId, options);
    },

    async clearRequestLogs(projectId: string): Promise<number> {
      const project = await deps.storage.findProjectById(projectId);
      if (!project) throw new NotFoundError("Project", projectId);
      return deps.storage.clearRequestLogsByProject(projectId);
    },

    async createEndpointFromLog(
      logId: string,
      options?: CreateEndpointFromLogOptions,
    ): Promise<CreateEndpointFromLogResult> {
      const log = await deps.storage.findRequestLogById(logId);
      if (!log) throw new NotFoundError("RequestLog", logId);

      const now = deps.clock.now();
      const endpointId = deps.idGenerator.generate();
      const scenarioId = deps.idGenerator.generate();
      const pathPattern = options?.pathPattern ?? log.path;

      const endpoint = await deps.storage.createEndpoint(
        createEndpointEntity({
          id: endpointId,
          projectId: log.projectId,
          method: log.method,
          pathPattern,
          name: options?.name ?? `${log.method} ${pathPattern}`,
          enabled: true,
          activeScenarioId: scenarioId,
          now,
        }),
      );

      const scenario = await deps.storage.createScenario(
        createScenarioEntity({
          id: scenarioId,
          endpointId: endpoint.id,
          name: "Default 200 OK",
          statusCode: options?.statusCode ?? 200,
          delayMs: 0,
          headers: { "content-type": "application/json" },
          body:
            options?.body ??
            JSON.stringify(
              {
                message: "Mocked from request inspector",
                method: log.method,
                path: pathPattern,
              },
              null,
              2,
            ),
          now,
        }),
      );

      return { endpoint, scenario };
    },
  };
}
