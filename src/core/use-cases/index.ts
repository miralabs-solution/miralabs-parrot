import { createEndpointUseCases } from "./endpoint.use-cases";
import { createMockRuntimeUseCases } from "./mock-runtime.use-cases";
import { createProjectUseCases } from "./project.use-cases";
import { createRequestLogUseCases } from "./request-log.use-cases";
import { createScenarioUseCases } from "./scenario.use-cases";
import type { UseCaseDependencies } from "./types";

export function createUseCases(deps: UseCaseDependencies) {
  return {
    ...createProjectUseCases(deps),
    ...createEndpointUseCases(deps),
    ...createScenarioUseCases(deps),
    ...createMockRuntimeUseCases(deps),
    ...createRequestLogUseCases(deps),
  };
}

export type ParrotUseCases = ReturnType<typeof createUseCases>;

export * from "./types";
export * from "./project.use-cases";
export * from "./endpoint.use-cases";
export * from "./scenario.use-cases";
export * from "./mock-runtime.use-cases";
export * from "./request-log.use-cases";
