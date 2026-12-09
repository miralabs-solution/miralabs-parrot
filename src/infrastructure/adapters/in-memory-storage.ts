import {
  ConflictError,
  type Endpoint,
  type ExportedEndpoint,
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

function cloneProject(project: Project): Project {
  return {
    ...project,
    createdAt: new Date(project.createdAt.getTime()),
    updatedAt: new Date(project.updatedAt.getTime()),
  };
}

function cloneEndpoint(endpoint: Endpoint): Endpoint {
  return {
    ...endpoint,
    createdAt: new Date(endpoint.createdAt.getTime()),
    updatedAt: new Date(endpoint.updatedAt.getTime()),
  };
}

function cloneScenario(scenario: Scenario): Scenario {
  return {
    ...scenario,
    headers: { ...scenario.headers },
    createdAt: new Date(scenario.createdAt.getTime()),
    updatedAt: new Date(scenario.updatedAt.getTime()),
  };
}

function cloneRequestLog(log: RequestLog): RequestLog {
  return {
    ...log,
    query: { ...log.query },
    headers: { ...log.headers },
    createdAt: new Date(log.createdAt.getTime()),
  };
}

export class InMemoryStorageAdapter implements StoragePort {
  private readonly projects = new Map<string, Project>();
  private readonly endpoints = new Map<string, Endpoint>();
  private readonly scenarios = new Map<string, Scenario>();
  private readonly logs = new Map<string, RequestLog>();

  async createProject(project: Project): Promise<Project> {
    for (const existing of this.projects.values()) {
      if (existing.slug === project.slug) {
        throw new ConflictError(
          `Project with slug "${project.slug}" already exists`,
          { slug: project.slug },
        );
      }
    }
    const stored = cloneProject(project);
    this.projects.set(stored.id, stored);
    return cloneProject(stored);
  }

  async findProjectById(id: string): Promise<Project | null> {
    const project = this.projects.get(id);
    return project ? cloneProject(project) : null;
  }

  async findProjectBySlug(slug: string): Promise<Project | null> {
    for (const project of this.projects.values()) {
      if (project.slug === slug) {
        return cloneProject(project);
      }
    }
    return null;
  }

  async listProjects(): Promise<Project[]> {
    return Array.from(this.projects.values())
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(cloneProject);
  }

  async updateProject(
    id: string,
    patch: UpdateProjectPatch,
  ): Promise<Project | null> {
    const existing = this.projects.get(id);
    if (!existing) return null;

    if (patch.slug && patch.slug !== existing.slug) {
      for (const other of this.projects.values()) {
        if (other.id !== id && other.slug === patch.slug) {
          throw new ConflictError(
            `Project with slug "${patch.slug}" already exists`,
            { slug: patch.slug },
          );
        }
      }
    }

    const updated: Project = {
      ...existing,
      slug: patch.slug ?? existing.slug,
      name: patch.name ?? existing.name,
      description: patch.description ?? existing.description,
      updatedAt: new Date(patch.updatedAt.getTime()),
    };

    this.projects.set(id, updated);
    return cloneProject(updated);
  }

  async deleteProject(id: string): Promise<boolean> {
    if (!this.projects.has(id)) return false;

    this.projects.delete(id);

    for (const endpoint of Array.from(this.endpoints.values())) {
      if (endpoint.projectId === id) {
        await this.deleteEndpoint(endpoint.id);
      }
    }

    for (const log of Array.from(this.logs.values())) {
      if (log.projectId === id) {
        this.logs.delete(log.id);
      }
    }

    return true;
  }

  async createEndpoint(endpoint: Endpoint): Promise<Endpoint> {
    const stored = cloneEndpoint(endpoint);
    this.endpoints.set(stored.id, stored);
    return cloneEndpoint(stored);
  }

  async findEndpointById(id: string): Promise<Endpoint | null> {
    const endpoint = this.endpoints.get(id);
    return endpoint ? cloneEndpoint(endpoint) : null;
  }

  async listEndpointsByProject(projectId: string): Promise<Endpoint[]> {
    return Array.from(this.endpoints.values())
      .filter((ep) => ep.projectId === projectId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(cloneEndpoint);
  }

  async updateEndpoint(
    id: string,
    patch: UpdateEndpointPatch,
  ): Promise<Endpoint | null> {
    const existing = this.endpoints.get(id);
    if (!existing) return null;

    const updated: Endpoint = {
      ...existing,
      method: patch.method ?? existing.method,
      pathPattern: patch.pathPattern ?? existing.pathPattern,
      name: patch.name ?? existing.name,
      enabled: patch.enabled ?? existing.enabled,
      activeScenarioId:
        patch.activeScenarioId !== undefined
          ? patch.activeScenarioId
          : existing.activeScenarioId,
      updatedAt: new Date(patch.updatedAt.getTime()),
    };

    this.endpoints.set(id, updated);
    return cloneEndpoint(updated);
  }

  async deleteEndpoint(id: string): Promise<boolean> {
    if (!this.endpoints.has(id)) return false;
    this.endpoints.delete(id);

    for (const scenario of Array.from(this.scenarios.values())) {
      if (scenario.endpointId === id) {
        this.scenarios.delete(scenario.id);
      }
    }

    return true;
  }

  async createScenario(scenario: Scenario): Promise<Scenario> {
    const stored = cloneScenario(scenario);
    this.scenarios.set(stored.id, stored);
    return cloneScenario(stored);
  }

  async findScenarioById(id: string): Promise<Scenario | null> {
    const scenario = this.scenarios.get(id);
    return scenario ? cloneScenario(scenario) : null;
  }

  async listScenariosByEndpoint(endpointId: string): Promise<Scenario[]> {
    return Array.from(this.scenarios.values())
      .filter((sc) => sc.endpointId === endpointId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map(cloneScenario);
  }

  async updateScenario(
    id: string,
    patch: UpdateScenarioPatch,
  ): Promise<Scenario | null> {
    const existing = this.scenarios.get(id);
    if (!existing) return null;

    const updated: Scenario = {
      ...existing,
      name: patch.name ?? existing.name,
      statusCode: patch.statusCode ?? existing.statusCode,
      delayMs: patch.delayMs ?? existing.delayMs,
      headers: patch.headers ? { ...patch.headers } : { ...existing.headers },
      body: patch.body ?? existing.body,
      updatedAt: new Date(patch.updatedAt.getTime()),
    };

    this.scenarios.set(id, updated);
    return cloneScenario(updated);
  }

  async deleteScenario(id: string): Promise<boolean> {
    const existing = this.scenarios.get(id);
    if (!existing) return false;

    this.scenarios.delete(id);

    const parentEndpoint = this.endpoints.get(existing.endpointId);
    if (parentEndpoint && parentEndpoint.activeScenarioId === id) {
      this.endpoints.set(parentEndpoint.id, {
        ...parentEndpoint,
        activeScenarioId: null,
      });
    }

    return true;
  }

  async createRequestLog(log: RequestLog): Promise<RequestLog> {
    const stored = cloneRequestLog(log);
    this.logs.set(stored.id, stored);
    return cloneRequestLog(stored);
  }

  async findRequestLogById(id: string): Promise<RequestLog | null> {
    const log = this.logs.get(id);
    return log ? cloneRequestLog(log) : null;
  }

  async listRequestLogsByProject(
    projectId: string,
    options?: ListRequestLogsOptions,
  ): Promise<RequestLog[]> {
    const limit = options?.limit ?? 100;
    return Array.from(this.logs.values())
      .filter((log) => log.projectId === projectId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map(cloneRequestLog);
  }

  async clearRequestLogsByProject(projectId: string): Promise<number> {
    let deleted = 0;
    for (const log of Array.from(this.logs.values())) {
      if (log.projectId === projectId) {
        this.logs.delete(log.id);
        deleted++;
      }
    }
    return deleted;
  }

  async exportProjectBundle(
    projectId: string,
  ): Promise<ProjectExportBundle | null> {
    const project = this.projects.get(projectId);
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
