import { describe, expect, it } from "vitest";
import type {
  ClockPort,
  IdGeneratorPort,
  PathMatcherPort,
  StoragePort,
  TemplateEnginePort,
} from "@/core/ports";

describe("Core Plug-and-Play Ports Contracts", () => {
  it("supports deterministic ClockPort and IdGeneratorPort implementations", () => {
    const fixedDate = new Date("2026-01-01T00:00:00.000Z");
    const clock: ClockPort = { now: () => fixedDate };
    let seq = 0;
    const ids: IdGeneratorPort = { generate: () => `id_${++seq}` };

    expect(clock.now()).toBe(fixedDate);
    expect(ids.generate()).toBe("id_1");
    expect(ids.generate()).toBe("id_2");
  });

  it("supports PathMatcherPort and TemplateEnginePort contracts", () => {
    const matcher: PathMatcherPort = {
      match: (pattern, path) =>
        pattern === path ? { matched: true, params: {} } : null,
      findBestMatch: (candidates, path) => {
        const hit = candidates.find((c) => c.pathPattern === path);
        return hit ? { item: hit, params: {} } : null;
      },
    };

    const engine: TemplateEnginePort = {
      render: (template, ctx) =>
        template.replace("{{params.id}}", ctx.params.id ?? ""),
      renderHeaders: (headers) => ({ ...headers }),
    };

    expect(matcher.match("/health", "/health")).toEqual({
      matched: true,
      params: {},
    });
    expect(
      engine.render("user={{params.id}}", {
        params: { id: "42" },
        query: {},
        body: null,
        headers: {},
      }),
    ).toBe("user=42");
  });

  it("exposes StoragePort interface with all required repository methods", () => {
    const requiredMethods: Array<keyof StoragePort> = [
      "createProject",
      "findProjectById",
      "findProjectBySlug",
      "listProjects",
      "updateProject",
      "deleteProject",
      "createEndpoint",
      "findEndpointById",
      "listEndpointsByProject",
      "updateEndpoint",
      "deleteEndpoint",
      "createScenario",
      "findScenarioById",
      "listScenariosByEndpoint",
      "updateScenario",
      "deleteScenario",
      "createRequestLog",
      "findRequestLogById",
      "listRequestLogsByProject",
      "clearRequestLogsByProject",
      "exportProjectBundle",
      "importProjectBundle",
    ];

    expect(requiredMethods).toHaveLength(22);
  });
});
