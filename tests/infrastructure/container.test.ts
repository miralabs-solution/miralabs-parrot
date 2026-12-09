import { describe, expect, it } from "vitest";
import { createContainer } from "@/infrastructure/container";

describe("DI Container (Plug-and-Play Storage Swapping)", () => {
  it("wires InMemoryStorageAdapter when storageDriver is 'memory'", async () => {
    const container = await createContainer({ storageDriver: "memory" });
    expect(container.storageDriver).toBe("memory");

    const project = await container.useCases.createProject({
      slug: "mem-demo",
      name: "Memory Demo",
    });
    expect(project.slug).toBe("mem-demo");
    await container.close();
  });

  it("wires LibSqlStorageAdapter when storageDriver is 'libsql'", async () => {
    const container = await createContainer({
      storageDriver: "libsql",
      databaseUrl: ":memory:",
    });
    expect(container.storageDriver).toBe("libsql");

    const project = await container.useCases.createProject({
      slug: "sql-demo",
      name: "SQLite Demo",
    });
    const endpoint = await container.useCases.createEndpoint({
      projectId: project.id,
      method: "GET",
      pathPattern: "/hello/:name",
      name: "Say Hello",
    });
    await container.useCases.createScenario({
      endpointId: endpoint.id,
      name: "200 OK",
      statusCode: 200,
      body: '{"hello":"{{params.name}}"}',
    });

    const mockRes = await container.useCases.handleMockRequest({
      projectSlug: "sql-demo",
      method: "GET",
      path: "/hello/parrot",
      query: {},
      headers: {},
      body: null,
    });

    expect(mockRes.matched).toBe(true);
    expect(mockRes.statusCode).toBe(200);
    expect(JSON.parse(mockRes.body)).toEqual({ hello: "parrot" });

    await container.close();
  });
});
