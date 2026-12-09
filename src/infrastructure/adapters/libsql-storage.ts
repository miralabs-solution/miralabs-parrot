import { createClient, type Client } from "@libsql/client";
import { asc, desc, eq } from "drizzle-orm";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import {
  ConflictError,
  type Endpoint,
  type ExportedEndpoint,
  type HttpMethod,
  type Project,
  type ProjectExportBundle,
  type RequestLog,
  type Scenario,
} from "@/core/domain";
import type {
  ImportProjectBundleInput,
  ListRequestLogsOptions,
  StoragePort,
  UpdateEndpointPatch,
  UpdateProjectPatch,
  UpdateScenarioPatch,
} from "@/core/ports";
import {
  SCHEMA_DDL_STATEMENTS,
  endpointsTable,
  projectsTable,
  requestLogsTable,
  scenariosTable,
} from "@/infrastructure/db/schema";

export interface LibSqlStorageConfig {
  readonly url: string;
  readonly authToken?: string;
}

function parseJsonRecord(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    // Fallback to empty record for corrupted legacy data
  }
  return {};
}

function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = `${err.message} ${String((err as { cause?: unknown }).cause ?? "")}`;
  return /UNIQUE constraint failed|SQLITE_CONSTRAINT_UNIQUE/i.test(msg);
}

function mapProjectRow(row: typeof projectsTable.$inferSelect): Project {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    createdAt: new Date(row.createdAt.getTime()),
    updatedAt: new Date(row.updatedAt.getTime()),
  };
}

function mapEndpointRow(row: typeof endpointsTable.$inferSelect): Endpoint {
  return {
    id: row.id,
    projectId: row.projectId,
    method: row.method as HttpMethod,
    pathPattern: row.pathPattern,
    name: row.name,
    enabled: row.enabled,
    activeScenarioId: row.activeScenarioId,
    createdAt: new Date(row.createdAt.getTime()),
    updatedAt: new Date(row.updatedAt.getTime()),
  };
}

function mapScenarioRow(row: typeof scenariosTable.$inferSelect): Scenario {
  return {
    id: row.id,
    endpointId: row.endpointId,
    name: row.name,
    statusCode: row.statusCode,
    delayMs: row.delayMs,
    headers: parseJsonRecord(row.headersJson),
    body: row.body,
    createdAt: new Date(row.createdAt.getTime()),
    updatedAt: new Date(row.updatedAt.getTime()),
  };
}

function mapRequestLogRow(
  row: typeof requestLogsTable.$inferSelect,
): RequestLog {
  return {
    id: row.id,
    projectId: row.projectId,
    endpointId: row.endpointId,
    scenarioId: row.scenarioId,
    method: row.method as HttpMethod,
    path: row.path,
    query: parseJsonRecord(row.queryJson),
    headers: parseJsonRecord(row.headersJson),
    body: row.body,
    responseStatus: row.responseStatus,
    responseBody: row.responseBody,
    durationMs: row.durationMs,
    matched: row.matched,
    createdAt: new Date(row.createdAt.getTime()),
  };
}

export class LibSqlStorageAdapter implements StoragePort {
  private readonly client: Client;
  private readonly db: LibSQLDatabase;
  private schemaReadyPromise: Promise<void> | null = null;

  constructor(config: LibSqlStorageConfig) {
    this.client = createClient({
      url: config.url,
      authToken: config.authToken || undefined,
    });
    this.db = drizzle(this.client);
  }

  static async create(
    config: LibSqlStorageConfig,
  ): Promise<LibSqlStorageAdapter> {
    const adapter = new LibSqlStorageAdapter(config);
    await adapter.ensureSchema();
    return adapter;
  }

  private ensureSchema(): Promise<void> {
    if (!this.schemaReadyPromise) {
      this.schemaReadyPromise = (async () => {
        for (const stmt of SCHEMA_DDL_STATEMENTS) {
          await this.client.execute(stmt);
        }
      })();
    }
    return this.schemaReadyPromise;
  }

  async close(): Promise<void> {
    this.client.close();
  }

  async createProject(project: Project): Promise<Project> {
    await this.ensureSchema();
    try {
      await this.db.insert(projectsTable).values({
        id: project.id,
        slug: project.slug,
        name: project.name,
        description: project.description,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ConflictError(
          `Project with slug "${project.slug}" already exists`,
          { slug: project.slug },
        );
      }
      throw err;
    }
    return project;
  }

  async findProjectById(id: string): Promise<Project | null> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.id, id))
      .limit(1);
    const row = rows[0];
    return row ? mapProjectRow(row) : null;
  }

  async findProjectBySlug(slug: string): Promise<Project | null> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(projectsTable)
      .where(eq(projectsTable.slug, slug))
      .limit(1);
    const row = rows[0];
    return row ? mapProjectRow(row) : null;
  }

  async listProjects(): Promise<Project[]> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(projectsTable)
      .orderBy(asc(projectsTable.createdAt));
    return rows.map(mapProjectRow);
  }

  async updateProject(
    id: string,
    patch: UpdateProjectPatch,
  ): Promise<Project | null> {
    await this.ensureSchema();
    const existing = await this.findProjectById(id);
    if (!existing) return null;

    const nextSlug = patch.slug ?? existing.slug;
    const nextName = patch.name ?? existing.name;
    const nextDescription = patch.description ?? existing.description;

    try {
      await this.db
        .update(projectsTable)
        .set({
          slug: nextSlug,
          name: nextName,
          description: nextDescription,
          updatedAt: patch.updatedAt,
        })
        .where(eq(projectsTable.id, id));
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new ConflictError(
          `Project with slug "${nextSlug}" already exists`,
          { slug: nextSlug },
        );
      }
      throw err;
    }

    return this.findProjectById(id);
  }

  async deleteProject(id: string): Promise<boolean> {
    await this.ensureSchema();
    const existing = await this.findProjectById(id);
    if (!existing) return false;
    await this.db.delete(projectsTable).where(eq(projectsTable.id, id));
    return true;
  }

  async createEndpoint(endpoint: Endpoint): Promise<Endpoint> {
    await this.ensureSchema();
    await this.db.insert(endpointsTable).values({
      id: endpoint.id,
      projectId: endpoint.projectId,
      method: endpoint.method,
      pathPattern: endpoint.pathPattern,
      name: endpoint.name,
      enabled: endpoint.enabled,
      activeScenarioId: endpoint.activeScenarioId,
      createdAt: endpoint.createdAt,
      updatedAt: endpoint.updatedAt,
    });
    return endpoint;
  }

  async findEndpointById(id: string): Promise<Endpoint | null> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(endpointsTable)
      .where(eq(endpointsTable.id, id))
      .limit(1);
    const row = rows[0];
    return row ? mapEndpointRow(row) : null;
  }

  async listEndpointsByProject(projectId: string): Promise<Endpoint[]> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(endpointsTable)
      .where(eq(endpointsTable.projectId, projectId))
      .orderBy(asc(endpointsTable.createdAt));
    return rows.map(mapEndpointRow);
  }

  async updateEndpoint(
    id: string,
    patch: UpdateEndpointPatch,
  ): Promise<Endpoint | null> {
    await this.ensureSchema();
    const existing = await this.findEndpointById(id);
    if (!existing) return null;

    await this.db
      .update(endpointsTable)
      .set({
        method: patch.method ?? existing.method,
        pathPattern: patch.pathPattern ?? existing.pathPattern,
        name: patch.name ?? existing.name,
        enabled: patch.enabled ?? existing.enabled,
        activeScenarioId:
          patch.activeScenarioId !== undefined
            ? patch.activeScenarioId
            : existing.activeScenarioId,
        updatedAt: patch.updatedAt,
      })
      .where(eq(endpointsTable.id, id));

    return this.findEndpointById(id);
  }

  async deleteEndpoint(id: string): Promise<boolean> {
    await this.ensureSchema();
    const existing = await this.findEndpointById(id);
    if (!existing) return false;
    await this.db.delete(endpointsTable).where(eq(endpointsTable.id, id));
    return true;
  }

  async createScenario(scenario: Scenario): Promise<Scenario> {
    await this.ensureSchema();
    await this.db.insert(scenariosTable).values({
      id: scenario.id,
      endpointId: scenario.endpointId,
      name: scenario.name,
      statusCode: scenario.statusCode,
      delayMs: scenario.delayMs,
      headersJson: JSON.stringify(scenario.headers),
      body: scenario.body,
      createdAt: scenario.createdAt,
      updatedAt: scenario.updatedAt,
    });
    return scenario;
  }

  async findScenarioById(id: string): Promise<Scenario | null> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(scenariosTable)
      .where(eq(scenariosTable.id, id))
      .limit(1);
    const row = rows[0];
    return row ? mapScenarioRow(row) : null;
  }

  async listScenariosByEndpoint(endpointId: string): Promise<Scenario[]> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(scenariosTable)
      .where(eq(scenariosTable.endpointId, endpointId))
      .orderBy(asc(scenariosTable.createdAt));
    return rows.map(mapScenarioRow);
  }

  async updateScenario(
    id: string,
    patch: UpdateScenarioPatch,
  ): Promise<Scenario | null> {
    await this.ensureSchema();
    const existing = await this.findScenarioById(id);
    if (!existing) return null;

    await this.db
      .update(scenariosTable)
      .set({
        name: patch.name ?? existing.name,
        statusCode: patch.statusCode ?? existing.statusCode,
        delayMs: patch.delayMs ?? existing.delayMs,
        headersJson: JSON.stringify(patch.headers ?? existing.headers),
        body: patch.body ?? existing.body,
        updatedAt: patch.updatedAt,
      })
      .where(eq(scenariosTable.id, id));

    return this.findScenarioById(id);
  }

  async deleteScenario(id: string): Promise<boolean> {
    await this.ensureSchema();
    const existing = await this.findScenarioById(id);
    if (!existing) return false;

    const parentEndpoint = await this.findEndpointById(existing.endpointId);
    await this.db.delete(scenariosTable).where(eq(scenariosTable.id, id));

    if (parentEndpoint && parentEndpoint.activeScenarioId === id) {
      await this.db
        .update(endpointsTable)
        .set({ activeScenarioId: null })
        .where(eq(endpointsTable.id, parentEndpoint.id));
    }

    return true;
  }

  async createRequestLog(log: RequestLog): Promise<RequestLog> {
    await this.ensureSchema();
    await this.db.insert(requestLogsTable).values({
      id: log.id,
      projectId: log.projectId,
      endpointId: log.endpointId,
      scenarioId: log.scenarioId,
      method: log.method,
      path: log.path,
      queryJson: JSON.stringify(log.query),
      headersJson: JSON.stringify(log.headers),
      body: log.body,
      responseStatus: log.responseStatus,
      responseBody: log.responseBody,
      durationMs: log.durationMs,
      matched: log.matched,
      createdAt: log.createdAt,
    });
    return log;
  }

  async findRequestLogById(id: string): Promise<RequestLog | null> {
    await this.ensureSchema();
    const rows = await this.db
      .select()
      .from(requestLogsTable)
      .where(eq(requestLogsTable.id, id))
      .limit(1);
    const row = rows[0];
    return row ? mapRequestLogRow(row) : null;
  }

  async listRequestLogsByProject(
    projectId: string,
    options?: ListRequestLogsOptions,
  ): Promise<RequestLog[]> {
    await this.ensureSchema();
    const limit = options?.limit ?? 100;
    const rows = await this.db
      .select()
      .from(requestLogsTable)
      .where(eq(requestLogsTable.projectId, projectId))
      .orderBy(desc(requestLogsTable.createdAt))
      .limit(limit);
    return rows.map(mapRequestLogRow);
  }

  async clearRequestLogsByProject(projectId: string): Promise<number> {
    await this.ensureSchema();
    const existing = await this.db
      .select({ id: requestLogsTable.id })
      .from(requestLogsTable)
      .where(eq(requestLogsTable.projectId, projectId));
    if (existing.length === 0) return 0;

    await this.db
      .delete(requestLogsTable)
      .where(eq(requestLogsTable.projectId, projectId));
    return existing.length;
  }

  async exportProjectBundle(
    projectId: string,
  ): Promise<ProjectExportBundle | null> {
    await this.ensureSchema();
    const project = await this.findProjectById(projectId);
    if (!project) return null;

    const endpoints = await this.listEndpointsByProject(projectId);
    const exportedEndpoints: ExportedEndpoint[] = [];

    for (const ep of endpoints) {
      const scenarios = await this.listScenariosByEndpoint(ep.id);
      exportedEndpoints.push({
        method: ep.method,
        pathPattern: ep.pathPattern,
        name: ep.name,
        enabled: ep.enabled,
        scenarios: scenarios.map((sc) => ({
          name: sc.name,
          statusCode: sc.statusCode,
          delayMs: sc.delayMs,
          headers: { ...sc.headers },
          body: sc.body,
          isActive: ep.activeScenarioId === sc.id,
        })),
      });
    }

    return {
      version: "1.0",
      exportedAt: new Date().toISOString(),
      project: {
        slug: project.slug,
        name: project.name,
        description: project.description,
      },
      endpoints: exportedEndpoints,
    };
  }

  async importProjectBundle(input: ImportProjectBundleInput): Promise<Project> {
    await this.ensureSchema();
    const createdProject = await this.createProject(input.project);
    for (const endpoint of input.endpoints) {
      await this.createEndpoint(endpoint);
    }
    for (const scenario of input.scenarios) {
      await this.createScenario(scenario);
    }
    return createdProject;
  }
}
