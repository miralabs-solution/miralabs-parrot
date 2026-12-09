import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetContainer } from "@/infrastructure/container";
import * as projectsRoute from "@/app/api/admin/projects/route";
import * as projectByIdRoute from "@/app/api/admin/projects/[projectId]/route";
import * as projectExportRoute from "@/app/api/admin/projects/[projectId]/export/route";
import * as projectImportRoute from "@/app/api/admin/projects/import/route";
import * as projectEndpointsRoute from "@/app/api/admin/projects/[projectId]/endpoints/route";
import * as projectLogsRoute from "@/app/api/admin/projects/[projectId]/logs/route";
import * as endpointByIdRoute from "@/app/api/admin/endpoints/[endpointId]/route";
import * as activeScenarioRoute from "@/app/api/admin/endpoints/[endpointId]/active-scenario/route";
import * as endpointScenariosRoute from "@/app/api/admin/endpoints/[endpointId]/scenarios/route";
import * as createEndpointFromLogRoute from "@/app/api/admin/logs/[logId]/create-endpoint/route";
import * as mockWildcardRoute from "@/app/m/[projectSlug]/[...path]/route";

function jsonRequest(url: string, method: string, body?: unknown, headers?: Record<string, string>) {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Next.js Thin Layer: Admin API & Mock Runtime Integration", () => {
  beforeEach(async () => {
    process.env.STORAGE_DRIVER = "memory";
    await resetContainer();
  });

  afterEach(async () => {
    await resetContainer();
  });

  it("handles full Admin CRUD, Mock Runtime templating, x-mock-scenario override, and 1-click 404->Endpoint", async () => {
    // 1. Create Project
    const createProjRes = await projectsRoute.POST(
      jsonRequest("http://localhost/api/admin/projects", "POST", {
        slug: "store-api",
        name: "Store API",
        description: "E-commerce mocks",
      }),
    );
    expect(createProjRes.status).toBe(201);
    const project = await createProjRes.json();
    expect(project.slug).toBe("store-api");

    // Duplicate slug -> 409 Conflict
    const dupProjRes = await projectsRoute.POST(
      jsonRequest("http://localhost/api/admin/projects", "POST", {
        slug: "store-api",
        name: "Duplicate",
      }),
    );
    expect(dupProjRes.status).toBe(409);

    // 2. Create Endpoint
    const createEpRes = await projectEndpointsRoute.POST(
      jsonRequest(
        `http://localhost/api/admin/projects/${project.id}/endpoints`,
        "POST",
        {
          method: "POST",
          pathPattern: "/orders/:orderId",
          name: "Create Order",
        },
      ),
      { params: Promise.resolve({ projectId: project.id }) },
    );
    expect(createEpRes.status).toBe(201);
    const endpoint = await createEpRes.json();

    // 3. Create 2 Scenarios
    const sc1Res = await endpointScenariosRoute.POST(
      jsonRequest(
        `http://localhost/api/admin/endpoints/${endpoint.id}/scenarios`,
        "POST",
        {
          name: "Success 201",
          statusCode: 201,
          delayMs: 0,
          headers: {
            "content-type": "application/json",
            "x-order-id": "{{params.orderId}}",
          },
          body: '{"orderId":"{{params.orderId}}","item":"{{body.item}}","buyer":"{{faker.th.person.fullName}}"}',
        },
      ),
      { params: Promise.resolve({ endpointId: endpoint.id }) },
    );
    expect(sc1Res.status).toBe(201);
    const sc1 = await sc1Res.json();

    const sc2Res = await endpointScenariosRoute.POST(
      jsonRequest(
        `http://localhost/api/admin/endpoints/${endpoint.id}/scenarios`,
        "POST",
        {
          name: "Out of Stock",
          statusCode: 409,
          body: '{"error":"out_of_stock"}',
        },
      ),
      { params: Promise.resolve({ endpointId: endpoint.id }) },
    );
    expect(sc2Res.status).toBe(201);
    const sc2 = await sc2Res.json();

    // 4. Hit Mock Runtime -> uses active scenario (sc1)
    const mockHitRes = await mockWildcardRoute.POST(
      jsonRequest("http://localhost/m/store-api/orders/ORD-77", "POST", {
        item: "Mechanical Keyboard",
      }),
      {
        params: Promise.resolve({
          projectSlug: "store-api",
          path: ["orders", "ORD-77"],
        }),
      },
    );
    expect(mockHitRes.status).toBe(201);
    expect(mockHitRes.headers.get("x-order-id")).toBe("ORD-77");
    const mockHitBody = await mockHitRes.json();
    expect(mockHitBody.orderId).toBe("ORD-77");
    expect(mockHitBody.item).toBe("Mechanical Keyboard");
    expect(mockHitBody.buyer).toMatch(/[\u0E00-\u0E7F]/);

    // 5. Hit Mock Runtime with x-mock-scenario header override -> uses sc2
    const overrideRes = await mockWildcardRoute.POST(
      jsonRequest(
        "http://localhost/m/store-api/orders/ORD-77",
        "POST",
        { item: "Mouse" },
        { "x-mock-scenario": "Out of Stock" },
      ),
      {
        params: Promise.resolve({
          projectSlug: "store-api",
          path: ["orders", "ORD-77"],
        }),
      },
    );
    expect(overrideRes.status).toBe(409);
    expect(await overrideRes.json()).toEqual({ error: "out_of_stock" });

    // 6. Switch active scenario via 1-click Admin API
    const switchRes = await activeScenarioRoute.POST(
      jsonRequest(
        `http://localhost/api/admin/endpoints/${endpoint.id}/active-scenario`,
        "POST",
        { scenarioId: sc2.id },
      ),
      { params: Promise.resolve({ endpointId: endpoint.id }) },
    );
    expect(switchRes.status).toBe(200);
    const switchedEp = await switchRes.json();
    expect(switchedEp.activeScenarioId).toBe(sc2.id);

    // Verify endpoint GET reflects updated activeScenarioId
    const getEpRes = await endpointByIdRoute.GET(
      new Request(`http://localhost/api/admin/endpoints/${endpoint.id}`),
      { params: Promise.resolve({ endpointId: endpoint.id }) },
    );
    expect((await getEpRes.json()).activeScenarioId).toBe(sc2.id);
    expect(sc1.id).not.toBe(sc2.id);

    // 7. Hit unknown path -> 404 logged -> 1-click Create Endpoint from 404 log
    const missRes = await mockWildcardRoute.GET(
      new Request("http://localhost/m/store-api/shipping/rates"),
      {
        params: Promise.resolve({
          projectSlug: "store-api",
          path: ["shipping", "rates"],
        }),
      },
    );
    expect(missRes.status).toBe(404);

    const logsRes = await projectLogsRoute.GET(
      new Request(`http://localhost/api/admin/projects/${project.id}/logs`),
      { params: Promise.resolve({ projectId: project.id }) },
    );
    const logs = await logsRes.json();
    const missLog = logs.find((l: { matched: boolean }) => !l.matched);
    expect(missLog).toBeDefined();

    const fromLogRes = await createEndpointFromLogRoute.POST(
      jsonRequest(
        `http://localhost/api/admin/logs/${missLog.id}/create-endpoint`,
        "POST",
        {},
      ),
      { params: Promise.resolve({ logId: missLog.id }) },
    );
    expect(fromLogRes.status).toBe(201);

    // Now GET /shipping/rates returns 200!
    const nowHitRes = await mockWildcardRoute.GET(
      new Request("http://localhost/m/store-api/shipping/rates"),
      {
        params: Promise.resolve({
          projectSlug: "store-api",
          path: ["shipping", "rates"],
        }),
      },
    );
    expect(nowHitRes.status).toBe(200);

    // 8. Export & Import JSON via Admin API
    const exportRes = await projectExportRoute.GET(
      new Request(`http://localhost/api/admin/projects/${project.id}/export`),
      { params: Promise.resolve({ projectId: project.id }) },
    );
    expect(exportRes.status).toBe(200);
    const bundle = await exportRes.json();

    const importRes = await projectImportRoute.POST(
      jsonRequest("http://localhost/api/admin/projects/import", "POST", {
        bundle,
        slugOverride: "store-api-copy",
      }),
    );
    expect(importRes.status).toBe(201);
    const imported = await importRes.json();
    expect(imported.slug).toBe("store-api-copy");

    // 9. Missing project -> 404
    const notFoundRes = await projectByIdRoute.GET(
      new Request("http://localhost/api/admin/projects/non-existent"),
      { params: Promise.resolve({ projectId: "non-existent" }) },
    );
    expect(notFoundRes.status).toBe(404);
  });
});
