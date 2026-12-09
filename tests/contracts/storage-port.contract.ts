import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ConflictError,
  createEndpointEntity,
  createProjectEntity,
  createRequestLogEntity,
  createScenarioEntity,
} from "@/core/domain";
import type { StoragePort } from "@/core/ports";

export interface StorageContractContext {
  storage: StoragePort;
  cleanup?: () => Promise<void>;
}

export function runStoragePortContractTests(
  adapterName: string,
  createContext: () => Promise<StorageContractContext>,
) {
  describe(`StoragePort Contract: ${adapterName}`, () => {
    let storage: StoragePort;
    let cleanup: (() => Promise<void>) | undefined;

    beforeEach(async () => {
      const ctx = await createContext();
      storage = ctx.storage;
      cleanup = ctx.cleanup;
    });

    afterEach(async () => {
      if (cleanup) {
        await cleanup();
      }
    });

    it("supports Project CRUD and enforces unique slugs", async () => {
      const t1 = new Date("2026-01-01T00:00:01.000Z");
      const t2 = new Date("2026-01-01T00:00:02.000Z");

      const p1 = createProjectEntity({
        id: "proj_1",
        slug: "alpha-api",
        name: "Alpha API",
        description: "First",
        now: t1,
      });

      const created = await storage.createProject(p1);
      expect(created).toEqual(p1);
      expect(await storage.findProjectById("proj_1")).toEqual(p1);
      expect(await storage.findProjectBySlug("alpha-api")).toEqual(p1);
      expect(await storage.listProjects()).toEqual([p1]);

      // Duplicate slug throws ConflictError
      await expect(
        storage.createProject(
          createProjectEntity({
            id: "proj_dup",
            slug: "alpha-api",
            name: "Duplicate",
            now: t2,
          }),
        ),
      ).rejects.toThrow(ConflictError);

      // Update project
      const updated = await storage.updateProject("proj_1", {
        name: "Alpha API v2",
        description: "Updated",
        updatedAt: t2,
      });
      expect(updated?.name).toBe("Alpha API v2");
      expect(updated?.description).toBe("Updated");
      expect(updated?.updatedAt).toEqual(t2);

      // Delete project
      expect(await storage.deleteProject("proj_1")).toBe(true);
      expect(await storage.deleteProject("proj_1")).toBe(false);
      expect(await storage.findProjectById("proj_1")).toBeNull();
    });

    it("supports Endpoint & Scenario CRUD, activeScenarioId clearing, and cascade deletes", async () => {
      const t1 = new Date("2026-01-01T00:00:01.000Z");
      const t2 = new Date("2026-01-01T00:00:02.000Z");

      const project = await storage.createProject(
        createProjectEntity({
          id: "proj_1",
          slug: "shop",
          name: "Shop",
          now: t1,
        }),
      );

      const endpoint = await storage.createEndpoint(
        createEndpointEntity({
          id: "ep_1",
          projectId: project.id,
          method: "GET",
          pathPattern: "/items/:id",
          name: "Get Item",
          now: t1,
        }),
      );

      expect(await storage.listEndpointsByProject(project.id)).toEqual([
        endpoint,
      ]);

      const sc1 = await storage.createScenario(
        createScenarioEntity({
          id: "sc_1",
          endpointId: endpoint.id,
          name: "OK",
          statusCode: 200,
          delayMs: 25,
          headers: { "content-type": "application/json", "x-test": "1" },
          body: '{"ok":true}',
          now: t1,
        }),
      );

      await storage.updateEndpoint(endpoint.id, {
        activeScenarioId: sc1.id,
        updatedAt: t2,
      });

      const foundSc = await storage.findScenarioById(sc1.id);
      expect(foundSc).toEqual(sc1);

      const updatedSc = await storage.updateScenario(sc1.id, {
        statusCode: 201,
        body: '{"created":true}',
        updatedAt: t2,
      });
      expect(updatedSc?.statusCode).toBe(201);
      expect(updatedSc?.body).toBe('{"created":true}');

      // Deleting active scenario clears endpoint.activeScenarioId
      expect(await storage.deleteScenario(sc1.id)).toBe(true);
      const epAfterScDelete = await storage.findEndpointById(endpoint.id);
      expect(epAfterScDelete?.activeScenarioId).toBeNull();

      // Re-add scenario + log and verify project cascade delete
      await storage.createScenario(
        createScenarioEntity({
          id: "sc_2",
          endpointId: endpoint.id,
          name: "Fallback",
          statusCode: 200,
          body: "{}",
          now: t2,
        }),
      );
      await storage.createRequestLog(
        createRequestLogEntity({
          id: "log_1",
          projectId: project.id,
          endpointId: endpoint.id,
          scenarioId: "sc_2",
          method: "GET",
          path: "/items/1",
          responseStatus: 200,
          responseBody: "{}",
          durationMs: 5,
          matched: true,
          now: t2,
        }),
      );

      await storage.deleteProject(project.id);
      expect(await storage.findEndpointById(endpoint.id)).toBeNull();
      expect(await storage.findScenarioById("sc_2")).toBeNull();
      expect(await storage.findRequestLogById("log_1")).toBeNull();
    });

    it("stores and queries RequestLogs newest-first with limit and clear support", async () => {
      const t1 = new Date("2026-01-01T00:00:01.000Z");
      const t2 = new Date("2026-01-01T00:00:02.000Z");
      const t3 = new Date("2026-01-01T00:00:03.000Z");

      const project = await storage.createProject(
        createProjectEntity({
          id: "proj_logs",
          slug: "logs-api",
          name: "Logs API",
          now: t1,
        }),
      );

      await storage.createRequestLog(
        createRequestLogEntity({
          id: "log_1",
          projectId: project.id,
          method: "GET",
          path: "/first",
          query: { a: "1" },
          headers: { "x-a": "1" },
          responseStatus: 404,
          responseBody: "miss",
          durationMs: 2,
          matched: false,
          now: t1,
        }),
      );
      await storage.createRequestLog(
        createRequestLogEntity({
          id: "log_2",
          projectId: project.id,
          method: "POST",
          path: "/second",
          body: '{"hello":"world"}',
          responseStatus: 201,
          responseBody: "ok",
          durationMs: 10,
          matched: true,
          now: t2,
        }),
      );
      await storage.createRequestLog(
        createRequestLogEntity({
          id: "log_3",
          projectId: project.id,
          method: "DELETE",
          path: "/third",
          responseStatus: 204,
          responseBody: "",
          durationMs: 4,
          matched: true,
          now: t3,
        }),
      );

      const topTwo = await storage.listRequestLogsByProject(project.id, {
        limit: 2,
      });
      expect(topTwo.map((l) => l.id)).toEqual(["log_3", "log_2"]);

      const cleared = await storage.clearRequestLogsByProject(project.id);
      expect(cleared).toBe(3);
      expect(await storage.listRequestLogsByProject(project.id)).toEqual([]);
    });

    it("exports and imports a Project bundle atomically", async () => {
      const now = new Date("2026-01-01T00:00:00.000Z");
      const project = await storage.createProject(
        createProjectEntity({
          id: "proj_exp",
          slug: "export-me",
          name: "Export Me",
          description: "Bundle test",
          now,
        }),
      );
      const endpoint = await storage.createEndpoint(
        createEndpointEntity({
          id: "ep_exp",
          projectId: project.id,
          method: "GET",
          pathPattern: "/ping",
          name: "Ping",
          activeScenarioId: "sc_exp",
          now,
        }),
      );
      await storage.createScenario(
        createScenarioEntity({
          id: "sc_exp",
          endpointId: endpoint.id,
          name: "Pong",
          statusCode: 200,
          body: '{"pong":true}',
          now,
        }),
      );

      const bundle = await storage.exportProjectBundle(project.id);
      expect(bundle?.project.slug).toBe("export-me");
      expect(bundle?.endpoints).toHaveLength(1);
      expect(bundle?.endpoints[0]?.scenarios[0]?.isActive).toBe(true);

      const importedProject = createProjectEntity({
        id: "proj_imp",
        slug: "imported-copy",
        name: "Imported Copy",
        description: "Bundle test",
        now,
      });
      const importedEndpoint = createEndpointEntity({
        id: "ep_imp",
        projectId: importedProject.id,
        method: "GET",
        pathPattern: "/ping",
        name: "Ping",
        activeScenarioId: "sc_imp",
        now,
      });
      const importedScenario = createScenarioEntity({
        id: "sc_imp",
        endpointId: importedEndpoint.id,
        name: "Pong",
        statusCode: 200,
        body: '{"pong":true}',
        now,
      });

      const saved = await storage.importProjectBundle({
        project: importedProject,
        endpoints: [importedEndpoint],
        scenarios: [importedScenario],
      });
      expect(saved.slug).toBe("imported-copy");
      expect(await storage.listEndpointsByProject(saved.id)).toHaveLength(1);
      expect(
        await storage.listScenariosByEndpoint(importedEndpoint.id),
      ).toHaveLength(1);
    });
  });
}
