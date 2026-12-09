import {
  NotFoundError,
  createRequestLogEntity,
  normalizeHttpMethod,
  normalizePathPattern,
  normalizeSlug,
  type Scenario,
} from "@/core/domain";
import type { UseCaseDependencies } from "./types";

export interface HandleMockRequestInput {
  readonly projectSlug: string;
  readonly method: string;
  readonly path: string;
  readonly query: Record<string, string>;
  readonly headers: Record<string, string>;
  readonly body: string | null;
}

export interface HandleMockRequestOutput {
  readonly matched: boolean;
  readonly statusCode: number;
  readonly delayMs: number;
  readonly headers: Record<string, string>;
  readonly body: string;
  readonly endpointId: string | null;
  readonly scenarioId: string | null;
  readonly logId: string;
}

function getHeaderValue(
  headers: Record<string, string>,
  targetName: string,
): string | undefined {
  const lowerTarget = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lowerTarget) {
      return value;
    }
  }
  return undefined;
}

function resolveScenario(
  scenarios: readonly Scenario[],
  activeScenarioId: string | null,
  overrideHeader: string | undefined,
): Scenario | null {
  if (scenarios.length === 0) return null;

  if (overrideHeader && overrideHeader.trim().length > 0) {
    const target = overrideHeader.trim();
    const targetLower = target.toLowerCase();
    const overridden = scenarios.find(
      (sc) => sc.id === target || sc.name.toLowerCase() === targetLower,
    );
    if (overridden) return overridden;
  }

  if (activeScenarioId) {
    const active = scenarios.find((sc) => sc.id === activeScenarioId);
    if (active) return active;
  }

  return scenarios[0] ?? null;
}

export function createMockRuntimeUseCases(deps: UseCaseDependencies) {
  return {
    async handleMockRequest(
      input: HandleMockRequestInput,
    ): Promise<HandleMockRequestOutput> {
      const startTime = Date.now();
      const slug = normalizeSlug(input.projectSlug);
      const method = normalizeHttpMethod(input.method);
      const normalizedPath = normalizePathPattern(input.path);

      const project = await deps.storage.findProjectBySlug(slug);
      if (!project) {
        throw new NotFoundError("Project", slug);
      }

      const endpoints = await deps.storage.listEndpointsByProject(project.id);
      const candidates = endpoints.filter(
        (ep) => ep.enabled && ep.method === method,
      );

      const bestMatch = deps.pathMatcher.findBestMatch(
        candidates,
        normalizedPath,
      );

      if (!bestMatch) {
        const missBody = JSON.stringify({
          error: "No matching mock endpoint",
          projectSlug: slug,
          method,
          path: normalizedPath,
        });
        const missLog = await deps.storage.createRequestLog(
          createRequestLogEntity({
            id: deps.idGenerator.generate(),
            projectId: project.id,
            endpointId: null,
            scenarioId: null,
            method,
            path: normalizedPath,
            query: input.query,
            headers: input.headers,
            body: input.body,
            responseStatus: 404,
            responseBody: missBody,
            durationMs: Date.now() - startTime,
            matched: false,
            now: deps.clock.now(),
          }),
        );

        return {
          matched: false,
          statusCode: 404,
          delayMs: 0,
          headers: { "content-type": "application/json" },
          body: missBody,
          endpointId: null,
          scenarioId: null,
          logId: missLog.id,
        };
      }

      const scenarios = await deps.storage.listScenariosByEndpoint(
        bestMatch.item.id,
      );
      const overrideHeader = getHeaderValue(input.headers, "x-mock-scenario");
      const scenario = resolveScenario(
        scenarios,
        bestMatch.item.activeScenarioId,
        overrideHeader,
      );

      if (!scenario) {
        const noScenarioBody = JSON.stringify({
          error: "Matched endpoint has no configured scenarios",
          endpointId: bestMatch.item.id,
        });
        const log = await deps.storage.createRequestLog(
          createRequestLogEntity({
            id: deps.idGenerator.generate(),
            projectId: project.id,
            endpointId: bestMatch.item.id,
            scenarioId: null,
            method,
            path: normalizedPath,
            query: input.query,
            headers: input.headers,
            body: input.body,
            responseStatus: 404,
            responseBody: noScenarioBody,
            durationMs: Date.now() - startTime,
            matched: false,
            now: deps.clock.now(),
          }),
        );

        return {
          matched: false,
          statusCode: 404,
          delayMs: 0,
          headers: { "content-type": "application/json" },
          body: noScenarioBody,
          endpointId: bestMatch.item.id,
          scenarioId: null,
          logId: log.id,
        };
      }

      const templateContext = {
        params: bestMatch.params,
        query: input.query,
        body: input.body,
        headers: input.headers,
      };

      const renderedHeaders = deps.templateEngine.renderHeaders(
        scenario.headers,
        templateContext,
      );
      const renderedBody = deps.templateEngine.render(
        scenario.body,
        templateContext,
      );

      const log = await deps.storage.createRequestLog(
        createRequestLogEntity({
          id: deps.idGenerator.generate(),
          projectId: project.id,
          endpointId: bestMatch.item.id,
          scenarioId: scenario.id,
          method,
          path: normalizedPath,
          query: input.query,
          headers: input.headers,
          body: input.body,
          responseStatus: scenario.statusCode,
          responseBody: renderedBody,
          durationMs: Date.now() - startTime,
          matched: true,
          now: deps.clock.now(),
        }),
      );

      return {
        matched: true,
        statusCode: scenario.statusCode,
        delayMs: scenario.delayMs,
        headers: renderedHeaders,
        body: renderedBody,
        endpointId: bestMatch.item.id,
        scenarioId: scenario.id,
        logId: log.id,
      };
    },
  };
}
