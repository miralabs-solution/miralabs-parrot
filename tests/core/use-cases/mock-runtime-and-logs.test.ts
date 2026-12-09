import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/core/domain";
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

describe("Core Use Cases: Mock Runtime & Live Request Inspector", () => {
  it("matches endpoints, renders dynamic templates + headers, and logs the request", async () => {
    const { useCases } = buildTestHarness();
    const project = await useCases.createProject({
      slug: "crm",
      name: "CRM API",
    });
    const endpoint = await useCases.createEndpoint({
      projectId: project.id,
      method: "POST",
      pathPattern: "/customers/:id",
      name: "Upsert Customer",
    });
    const scenario = await useCases.createScenario({
      endpointId: endpoint.id,
      name: "Created",
      statusCode: 201,
      delayMs: 40,
      headers: {
        "content-type": "application/json",
        "x-customer-id": "{{params.id}}",
      },
      body: JSON.stringify({
        id: "{{params.id}}",
        source: "{{query.source}}",
        name: "{{body.name}}",
        thaiContact: "{{faker.th.person.fullName}}",
      }),
    });

    const result = await useCases.handleMockRequest({
      projectSlug: "crm",
      method: "POST",
      path: "/customers/cust-77",
      query: { source: "web" },
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Alice" }),
    });

    expect(result.matched).toBe(true);
    expect(result.statusCode).toBe(201);
    expect(result.delayMs).toBe(40);
    expect(result.endpointId).toBe(endpoint.id);
    expect(result.scenarioId).toBe(scenario.id);
    expect(result.headers["x-customer-id"]).toBe("cust-77");

    const parsedBody = JSON.parse(result.body);
    expect(parsedBody.id).toBe("cust-77");
    expect(parsedBody.source).toBe("web");
    expect(parsedBody.name).toBe("Alice");
    expect(parsedBody.thaiContact).toMatch(/[\u0E00-\u0E7F]/);

    const logs = await useCases.listRequestLogs(project.id);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.matched).toBe(true);
    expect(logs[0]?.responseStatus).toBe(201);
  });

  it("supports x-mock-scenario header override (by name or id) without mutating active scenario", async () => {
    const { useCases } = buildTestHarness();
    const project = await useCases.createProject({
      slug: "auth",
      name: "Auth API",
    });
    const endpoint = await useCases.createEndpoint({
      projectId: project.id,
      method: "GET",
      pathPattern: "/me",
      name: "Current User",
    });
    const activeSc = await useCases.createScenario({
      endpointId: endpoint.id,
      name: "Success 200",
      statusCode: 200,
      body: '{"ok":true}',
    });
    const unauthSc = await useCases.createScenario({
      endpointId: endpoint.id,
      name: "Unauthorized",
      statusCode: 401,
      body: '{"error":"unauthorized"}',
    });

    // Override by scenario name (case-insensitive)
    const byName = await useCases.handleMockRequest({
      projectSlug: "auth",
      method: "GET",
      path: "/me",
      query: {},
      headers: { "X-Mock-Scenario": "unauthorized" },
      body: null,
    });
    expect(byName.statusCode).toBe(401);
    expect(byName.scenarioId).toBe(unauthSc.id);

    // Override by scenario id
    const byId = await useCases.handleMockRequest({
      projectSlug: "auth",
      method: "GET",
      path: "/me",
      query: {},
      headers: { "x-mock-scenario": unauthSc.id },
      body: null,
    });
    expect(byId.statusCode).toBe(401);

    // Endpoint activeScenarioId remains unchanged
    const freshEndpoint = await useCases.getEndpointById(endpoint.id);
    expect(freshEndpoint.activeScenarioId).toBe(activeSc.id);
  });

  it("logs 404 misses and supports 1-click Create Endpoint from a 404 log", async () => {
    const { useCases } = buildTestHarness();
    const project = await useCases.createProject({
      slug: "orders",
      name: "Orders API",
    });

    const miss = await useCases.handleMockRequest({
      projectSlug: "orders",
      method: "GET",
      path: "/invoices/inv-100",
      query: { expand: "items" },
      headers: {},
      body: null,
    });

    expect(miss.matched).toBe(false);
    expect(miss.statusCode).toBe(404);

    const logs = await useCases.listRequestLogs(project.id);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.matched).toBe(false);

    // 1-click Create Endpoint from 404 log
    const created = await useCases.createEndpointFromLog(logs[0]!.id);
    expect(created.endpoint.method).toBe("GET");
    expect(created.endpoint.pathPattern).toBe("/invoices/inv-100");
    expect(created.endpoint.activeScenarioId).toBe(created.scenario.id);
    expect(created.scenario.statusCode).toBe(200);

    // Subsequent request to the same path now matches!
    const hit = await useCases.handleMockRequest({
      projectSlug: "orders",
      method: "GET",
      path: "/invoices/inv-100",
      query: {},
      headers: {},
      body: null,
    });
    expect(hit.matched).toBe(true);
    expect(hit.statusCode).toBe(200);

    // Clear logs works
    const clearedCount = await useCases.clearRequestLogs(project.id);
    expect(clearedCount).toBe(2);
    expect(await useCases.listRequestLogs(project.id)).toHaveLength(0);
  });

  it("throws NotFoundError when projectSlug does not exist", async () => {
    const { useCases } = buildTestHarness();

    await expect(
      useCases.handleMockRequest({
        projectSlug: "missing-project",
        method: "GET",
        path: "/ping",
        query: {},
        headers: {},
        body: null,
      }),
    ).rejects.toThrow(NotFoundError);
  });
});
