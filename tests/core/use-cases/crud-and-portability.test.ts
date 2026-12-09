import { describe, expect, it } from "vitest";
import { ConflictError, NotFoundError, ValidationError } from "@/core/domain";
import type { ClockPort, IdGeneratorPort } from "@/core/ports";
import { createUseCases } from "@/core/use-cases";
import {
  InMemoryStorageAdapter,
  PathMatcherAdapter,
  TemplateEngineAdapter,
} from "@/infrastructure/adapters";

function buildTestHarness() {
  let tick = 0;
  let seq = 0;
  const clock: ClockPort = {
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, ++tick)),
  };
  const idGenerator: IdGeneratorPort = {
    generate: () => `id_${++seq}`,
  };
  const storage = new InMemoryStorageAdapter();
  const useCases = createUseCases({
    storage,
    pathMatcher: new PathMatcherAdapter(),
    templateEngine: new TemplateEngineAdapter(),
    clock,
    idGenerator,
  });

  return { storage, useCases };
}

describe("Core Use Cases: CRUD & Export/Import Portability", () => {
  it("supports full Project CRUD and enforces unique slugs", async () => {
    const { useCases } = buildTestHarness();

    const created = await useCases.createProject({
      slug: "Demo-API",
      name: "Demo API",
      description: "First project",
    });

    expect(created.slug).toBe("demo-api");
    expect(await useCases.listProjects()).toHaveLength(1);
    expect(await useCases.getProjectBySlug("demo-api")).toEqual(created);

    await expect(
      useCases.createProject({ slug: "demo-api", name: "Duplicate" }),
    ).rejects.toThrow(ConflictError);

    const updated = await useCases.updateProject(created.id, {
      name: "Demo API v2",
      description: "Updated",
    });
    expect(updated.name).toBe("Demo API v2");

    await useCases.deleteProject(created.id);
    expect(await useCases.listProjects()).toHaveLength(0);
    await expect(useCases.getProjectById(created.id)).rejects.toThrow(
      NotFoundError,
    );
  });

  it("supports Endpoint & Scenario CRUD, auto-activates first scenario, and 1-click active scenario switching", async () => {
    const { useCases } = buildTestHarness();
    const project = await useCases.createProject({
      slug: "shop",
      name: "Shop API",
    });

    const endpoint = await useCases.createEndpoint({
      projectId: project.id,
      method: "get",
      pathPattern: "products/:id",
      name: "Get Product",
    });

    expect(endpoint.method).toBe("GET");
    expect(endpoint.pathPattern).toBe("/products/:id");
    expect(endpoint.activeScenarioId).toBeNull();

    const okScenario = await useCases.createScenario({
      endpointId: endpoint.id,
      name: "Success 200",
      statusCode: 200,
      body: '{"id":"{{params.id}}"}',
    });

    // First scenario becomes active automatically
    const afterFirst = await useCases.getEndpointById(endpoint.id);
    expect(afterFirst.activeScenarioId).toBe(okScenario.id);

    const errScenario = await useCases.createScenario({
      endpointId: endpoint.id,
      name: "Server Error 500",
      statusCode: 500,
      delayMs: 50,
      body: '{"error":"boom"}',
    });

    // 1-click switch active scenario
    const switched = await useCases.setActiveScenario(
      endpoint.id,
      errScenario.id,
    );
    expect(switched.activeScenarioId).toBe(errScenario.id);

    // Deleting active scenario clears activeScenarioId
    await useCases.deleteScenario(errScenario.id);
    const afterDelete = await useCases.getEndpointById(endpoint.id);
    expect(afterDelete.activeScenarioId).toBeNull();
  });

  it("rejects setting active scenario from another endpoint", async () => {
    const { useCases } = buildTestHarness();
    const project = await useCases.createProject({ slug: "p1", name: "P1" });
    const ep1 = await useCases.createEndpoint({
      projectId: project.id,
      method: "GET",
      pathPattern: "/a",
      name: "A",
    });
    const ep2 = await useCases.createEndpoint({
      projectId: project.id,
      method: "GET",
      pathPattern: "/b",
      name: "B",
    });
    const sc2 = await useCases.createScenario({
      endpointId: ep2.id,
      name: "B 200",
      statusCode: 200,
      body: "{}",
    });

    await expect(
      useCases.setActiveScenario(ep1.id, sc2.id),
    ).rejects.toThrow(ValidationError);
  });

  it("exports and imports a Project JSON bundle losslessly", async () => {
    const { useCases } = buildTestHarness();
    const project = await useCases.createProject({
      slug: "payments",
      name: "Payments API",
      description: "Billing mocks",
    });
    const endpoint = await useCases.createEndpoint({
      projectId: project.id,
      method: "POST",
      pathPattern: "/charges",
      name: "Create Charge",
    });
    const sc1 = await useCases.createScenario({
      endpointId: endpoint.id,
      name: "Approved",
      statusCode: 201,
      delayMs: 100,
      headers: { "content-type": "application/json", "x-env": "mock" },
      body: '{"status":"approved"}',
    });
    const sc2 = await useCases.createScenario({
      endpointId: endpoint.id,
      name: "Declined",
      statusCode: 402,
      body: '{"status":"declined"}',
    });
    await useCases.setActiveScenario(endpoint.id, sc2.id);

    const bundle = await useCases.exportProjectJson(project.id);
    expect(bundle.version).toBe("1.0");
    expect(bundle.project.slug).toBe("payments");
    expect(bundle.endpoints).toHaveLength(1);
    expect(bundle.endpoints[0]?.scenarios).toHaveLength(2);
    expect(
      bundle.endpoints[0]?.scenarios.find((s) => s.name === sc1.name)?.isActive,
    ).toBe(false);
    expect(
      bundle.endpoints[0]?.scenarios.find((s) => s.name === sc2.name)?.isActive,
    ).toBe(true);

    // Import into a new slug
    const imported = await useCases.importProjectJson(bundle, {
      slugOverride: "payments-clone",
    });
    expect(imported.slug).toBe("payments-clone");

    const importedEndpoints = await useCases.listEndpoints(imported.id);
    expect(importedEndpoints).toHaveLength(1);
    const importedScenarios = await useCases.listScenarios(
      importedEndpoints[0]!.id,
    );
    expect(importedScenarios).toHaveLength(2);
    const active = importedScenarios.find(
      (s) => s.id === importedEndpoints[0]!.activeScenarioId,
    );
    expect(active?.name).toBe("Declined");
    expect(active?.statusCode).toBe(402);
  });
});
