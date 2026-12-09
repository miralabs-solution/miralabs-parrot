"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { HTTP_METHODS, type HttpMethod } from "@/core/domain";
import {
  TEMPLATE_SNIPPETS,
  buildCurlCommand,
  fillSamplePathParams,
  formatKeyValueLines,
  parseKeyValueLines,
  prettyPrintBody,
} from "@/app/_lib/studio-utils";
import type {
  EndpointDto,
  ProjectDto,
  RequestLogDto,
  ScenarioDto,
} from "./types";

interface ParrotStudioProps {
  readonly appVersion: string;
  readonly storageDriver: string;
}

type StudioTab = "scenarios" | "try-it" | "inspector";

interface TryItResponse {
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  body: string;
}

const METHOD_BADGE: Record<HttpMethod, string> = {
  GET: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  POST: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  PUT: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  PATCH: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  DELETE: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  OPTIONS: "bg-slate-500/20 text-slate-300 border-slate-500/40",
  HEAD: "bg-slate-500/20 text-slate-300 border-slate-500/40",
};

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.error?.message) message = errData.error.message;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export function ParrotStudio({ appVersion, storageDriver }: ParrotStudioProps) {
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [endpoints, setEndpoints] = useState<EndpointDto[]>([]);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>("");
  const [scenarios, setScenarios] = useState<ScenarioDto[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>("");
  const [logs, setLogs] = useState<RequestLogDto[]>([]);
  const [activeTab, setActiveTab] = useState<StudioTab>("scenarios");
  const [autoRefreshLogs, setAutoRefreshLogs] = useState<boolean>(true);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Project Modals
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectSlug, setNewProjectSlug] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDesc, setNewProjectDesc] = useState("");
  const [showImportModal, setShowImportModal] = useState(false);
  const [importJsonText, setImportJsonText] = useState("");
  const [importSlugOverride, setImportSlugOverride] = useState("");

  // New Endpoint form
  const [showNewEndpoint, setShowNewEndpoint] = useState(false);
  const [newEpMethod, setNewEpMethod] = useState<HttpMethod>("GET");
  const [newEpPath, setNewEpPath] = useState("/users/:id");
  const [newEpName, setNewEpName] = useState("");

  // Scenario editor state
  const [scName, setScName] = useState("");
  const [scStatus, setScStatus] = useState(200);
  const [scDelay, setScDelay] = useState(0);
  const [scHeadersText, setScHeadersText] = useState("content-type: application/json");
  const [scBody, setScBody] = useState('{\n  "ok": true\n}');

  // Try It state
  const [tryMethod, setTryMethod] = useState<HttpMethod>("GET");
  const [tryPath, setTryPath] = useState("/");
  const [tryQuery, setTryQuery] = useState("");
  const [tryScenarioOverride, setTryScenarioOverride] = useState("");
  const [tryHeadersText, setTryHeadersText] = useState("content-type: application/json");
  const [tryBody, setTryBody] = useState("");
  const [tryLoading, setTryLoading] = useState(false);
  const [tryResponse, setTryResponse] = useState<TryItResponse | null>(null);
  const [copiedCurl, setCopiedCurl] = useState(false);

  // Selected log detail
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );
  const selectedEndpoint = useMemo(
    () => endpoints.find((e) => e.id === selectedEndpointId) ?? null,
    [endpoints, selectedEndpointId],
  );
  const selectedScenario = useMemo(
    () => scenarios.find((s) => s.id === selectedScenarioId) ?? null,
    [scenarios, selectedScenarioId],
  );

  const notify = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Load projects
  const loadProjects = useCallback(async (preferredId?: string) => {
    const list = await apiJson<ProjectDto[]>("/api/admin/projects");
    setProjects(list);
    setSelectedProjectId((prev) => {
      if (preferredId && list.some((p) => p.id === preferredId)) return preferredId;
      if (prev && list.some((p) => p.id === prev)) return prev;
      return list[0]?.id ?? "";
    });
  }, []);

  // Load endpoints for selected project
  const loadEndpoints = useCallback(async (projectId: string, preferredId?: string) => {
    if (!projectId) {
      setEndpoints([]);
      setSelectedEndpointId("");
      return;
    }
    const list = await apiJson<EndpointDto[]>(`/api/admin/projects/${projectId}/endpoints`);
    setEndpoints(list);
    setSelectedEndpointId((prev) => {
      if (preferredId && list.some((e) => e.id === preferredId)) return preferredId;
      if (prev && list.some((e) => e.id === prev)) return prev;
      return list[0]?.id ?? "";
    });
  }, []);

  // Load scenarios for selected endpoint
  const loadScenarios = useCallback(async (endpointId: string, preferredId?: string) => {
    if (!endpointId) {
      setScenarios([]);
      setSelectedScenarioId("");
      return;
    }
    const list = await apiJson<ScenarioDto[]>(`/api/admin/endpoints/${endpointId}/scenarios`);
    setScenarios(list);
    setSelectedScenarioId((prev) => {
      if (preferredId && list.some((s) => s.id === preferredId)) return preferredId;
      if (prev && list.some((s) => s.id === prev)) return prev;
      return list[0]?.id ?? "";
    });
  }, []);

  // Load logs for selected project
  const loadLogs = useCallback(async (projectId: string) => {
    if (!projectId) {
      setLogs([]);
      return;
    }
    const list = await apiJson<RequestLogDto[]>(`/api/admin/projects/${projectId}/logs?limit=100`);
    setLogs(list);
  }, []);

  useEffect(() => {
    loadProjects().catch((err) => notify("err", err.message));
  }, [loadProjects, notify]);

  useEffect(() => {
    if (!selectedProjectId) return;
    loadEndpoints(selectedProjectId).catch((err) => notify("err", err.message));
    loadLogs(selectedProjectId).catch((err) => notify("err", err.message));
  }, [selectedProjectId, loadEndpoints, loadLogs, notify]);

  useEffect(() => {
    if (!selectedEndpointId) {
      setScenarios([]);
      setSelectedScenarioId("");
      return;
    }
    loadScenarios(selectedEndpointId).catch((err) => notify("err", err.message));
  }, [selectedEndpointId, loadScenarios, notify]);

  // Sync Try It defaults when switching endpoints
  useEffect(() => {
    if (!selectedEndpoint) return;
    setTryMethod(selectedEndpoint.method);
    setTryPath(fillSamplePathParams(selectedEndpoint.pathPattern));
    setTryScenarioOverride("");
    setTryResponse(null);
  }, [selectedEndpoint]);

  // Sync Scenario editor form when selecting a scenario
  useEffect(() => {
    if (!selectedScenario) return;
    setScName(selectedScenario.name);
    setScStatus(selectedScenario.statusCode);
    setScDelay(selectedScenario.delayMs);
    setScHeadersText(formatKeyValueLines(selectedScenario.headers));
    setScBody(selectedScenario.body);
  }, [selectedScenario]);

  // Auto-refresh live request logs
  useEffect(() => {
    if (!selectedProjectId || !autoRefreshLogs) return;
    const interval = setInterval(() => {
      loadLogs(selectedProjectId).catch(() => {});
    }, 2500);
    return () => clearInterval(interval);
  }, [selectedProjectId, autoRefreshLogs, loadLogs]);

  // Actions
  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiJson<ProjectDto>("/api/admin/projects", {
        method: "POST",
        body: JSON.stringify({
          slug: newProjectSlug,
          name: newProjectName,
          description: newProjectDesc,
        }),
      });
      setShowNewProject(false);
      setNewProjectSlug("");
      setNewProjectName("");
      setNewProjectDesc("");
      await loadProjects(created.id);
      notify("ok", `Created project /m/${created.slug}`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleDeleteProject() {
    if (!selectedProject) return;
    try {
      await apiJson(`/api/admin/projects/${selectedProject.id}`, { method: "DELETE" });
      await loadProjects();
      notify("ok", `Deleted project "${selectedProject.name}"`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleExportProject() {
    if (!selectedProject) return;
    try {
      const bundle = await apiJson<unknown>(`/api/admin/projects/${selectedProject.id}/export`);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${selectedProject.slug}.parrot.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify("ok", `Exported ${selectedProject.slug}.parrot.json`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleImportProject(e: React.FormEvent) {
    e.preventDefault();
    try {
      const parsed = JSON.parse(importJsonText);
      const created = await apiJson<ProjectDto>("/api/admin/projects/import", {
        method: "POST",
        body: JSON.stringify({
          bundle: parsed,
          slugOverride: importSlugOverride.trim() || undefined,
        }),
      });
      setShowImportModal(false);
      setImportJsonText("");
      setImportSlugOverride("");
      await loadProjects(created.id);
      notify("ok", `Imported project /m/${created.slug}`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleCreateEndpoint(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProject) return;
    try {
      const created = await apiJson<EndpointDto>(
        `/api/admin/projects/${selectedProject.id}/endpoints`,
        {
          method: "POST",
          body: JSON.stringify({
            method: newEpMethod,
            pathPattern: newEpPath,
            name: newEpName.trim() || `${newEpMethod} ${newEpPath}`,
          }),
        },
      );
      await apiJson<ScenarioDto>(`/api/admin/endpoints/${created.id}/scenarios`, {
        method: "POST",
        body: JSON.stringify({
          name: "Success 200",
          statusCode: 200,
          delayMs: 0,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            {
              ok: true,
              id: "{{params.id}}",
              name: "{{faker.th.person.fullName}}",
            },
            null,
            2,
          ),
        }),
      });
      setShowNewEndpoint(false);
      setNewEpName("");
      await loadEndpoints(selectedProject.id, created.id);
      await loadScenarios(created.id);
      notify("ok", `Created ${created.method} ${created.pathPattern}`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleToggleEndpointEnabled(ep: EndpointDto) {
    try {
      await apiJson<EndpointDto>(`/api/admin/endpoints/${ep.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !ep.enabled }),
      });
      if (selectedProject) await loadEndpoints(selectedProject.id, ep.id);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleDeleteEndpoint(ep: EndpointDto) {
    try {
      await apiJson(`/api/admin/endpoints/${ep.id}`, { method: "DELETE" });
      if (selectedProject) await loadEndpoints(selectedProject.id);
      notify("ok", `Deleted ${ep.method} ${ep.pathPattern}`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleAddScenario() {
    if (!selectedEndpoint) return;
    try {
      const created = await apiJson<ScenarioDto>(
        `/api/admin/endpoints/${selectedEndpoint.id}/scenarios`,
        {
          method: "POST",
          body: JSON.stringify({
            name: `Scenario ${scenarios.length + 1}`,
            statusCode: 200,
            delayMs: 0,
            headers: { "content-type": "application/json" },
            body: '{\n  "ok": true\n}',
          }),
        },
      );
      if (selectedProject) await loadEndpoints(selectedProject.id, selectedEndpoint.id);
      await loadScenarios(selectedEndpoint.id, created.id);
      notify("ok", `Added scenario "${created.name}"`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleSaveScenario(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedScenario || !selectedEndpoint) return;
    try {
      await apiJson<ScenarioDto>(`/api/admin/scenarios/${selectedScenario.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: scName,
          statusCode: Number(scStatus),
          delayMs: Number(scDelay),
          headers: parseKeyValueLines(scHeadersText),
          body: scBody,
        }),
      });
      await loadScenarios(selectedEndpoint.id, selectedScenario.id);
      notify("ok", `Saved scenario "${scName}"`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleSetActiveScenario(scenarioId: string) {
    if (!selectedEndpoint || !selectedProject) return;
    try {
      await apiJson(`/api/admin/endpoints/${selectedEndpoint.id}/active-scenario`, {
        method: "POST",
        body: JSON.stringify({ scenarioId }),
      });
      await loadEndpoints(selectedProject.id, selectedEndpoint.id);
      notify("ok", "Active scenario updated");
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleDeleteScenario(scenarioId: string) {
    if (!selectedEndpoint || !selectedProject) return;
    try {
      await apiJson(`/api/admin/scenarios/${scenarioId}`, { method: "DELETE" });
      await loadEndpoints(selectedProject.id, selectedEndpoint.id);
      await loadScenarios(selectedEndpoint.id);
      notify("ok", "Scenario deleted");
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  async function handleRunTryIt(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProject) return;
    setTryLoading(true);
    try {
      const cleanPath = tryPath.startsWith("/") ? tryPath : `/${tryPath}`;
      const cleanQuery = tryQuery.replace(/^\?/, "").trim();
      const targetUrl = `/m/${selectedProject.slug}${cleanPath}${
        cleanQuery ? `?${cleanQuery}` : ""
      }`;
      const headers = parseKeyValueLines(tryHeadersText);
      if (tryScenarioOverride.trim()) {
        headers["x-mock-scenario"] = tryScenarioOverride.trim();
      }
      const start = performance.now();
      const res = await fetch(targetUrl, {
        method: tryMethod,
        headers,
        body:
          tryMethod === "GET" || tryMethod === "HEAD"
            ? undefined
            : tryBody || undefined,
      });
      const elapsed = Math.round(performance.now() - start);
      const resBody = await res.text();
      const resHeaders: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        resHeaders[k] = v;
      });
      setTryResponse({
        status: res.status,
        durationMs: elapsed,
        headers: resHeaders,
        body: resBody,
      });
      await loadLogs(selectedProject.id);
    } catch (err) {
      notify("err", (err as Error).message);
    } finally {
      setTryLoading(false);
    }
  }

  const curlCommand = useMemo(() => {
    if (!selectedProject) return "";
    const origin =
      typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    return buildCurlCommand({
      baseUrl: origin,
      projectSlug: selectedProject.slug,
      method: tryMethod,
      path: tryPath,
      query: tryQuery,
      headers: parseKeyValueLines(tryHeadersText),
      scenarioOverride: tryScenarioOverride,
      body: tryBody,
    });
  }, [selectedProject, tryMethod, tryPath, tryQuery, tryHeadersText, tryScenarioOverride, tryBody]);

  async function handleCopyCurl() {
    if (!curlCommand) return;
    await navigator.clipboard.writeText(curlCommand);
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1800);
  }

  async function handleClearLogs() {
    if (!selectedProject) return;
    await apiJson(`/api/admin/projects/${selectedProject.id}/logs`, {
      method: "DELETE",
    });
    setLogs([]);
    notify("ok", "Cleared request logs");
  }

  async function handleCreateEndpointFromLog(log: RequestLogDto) {
    if (!selectedProject) return;
    try {
      const res = await apiJson<{ endpoint: EndpointDto; scenario: ScenarioDto }>(
        `/api/admin/logs/${log.id}/create-endpoint`,
        { method: "POST", body: JSON.stringify({}) },
      );
      await loadEndpoints(selectedProject.id, res.endpoint.id);
      await loadScenarios(res.endpoint.id, res.scenario.id);
      setActiveTab("scenarios");
      notify("ok", `Created ${res.endpoint.method} ${res.endpoint.pathPattern} from 404 log`);
    } catch (err) {
      notify("err", (err as Error).message);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/80 px-5 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 font-mono text-sm font-bold text-emerald-300 ring-1 ring-emerald-500/40">
            P
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-white">
                Parrot Studio
              </h1>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                v{appVersion} · {storageDriver}
              </span>
            </div>
            {selectedProject && (
              <p className="font-mono text-xs text-emerald-400">
                /m/{selectedProject.slug}/...
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Active project"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            {projects.length === 0 ? (
              <option value="">No projects yet</option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (/m/{p.slug})
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={() => setShowNewProject(true)}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            + New Project
          </button>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Import JSON
          </button>

          {selectedProject && (
            <>
              <button
                type="button"
                onClick={handleExportProject}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
              >
                Delete
              </button>
            </>
          )}
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div
          className={`fixed right-5 bottom-5 z-50 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.kind === "ok"
              ? "border-emerald-500/40 bg-emerald-950/90 text-emerald-200"
              : "border-rose-500/40 bg-rose-950/90 text-rose-200"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Main Layout */}
      {!selectedProject ? (
        <main className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <h2 className="text-xl font-semibold text-white">
            Welcome to Parrot Studio
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            Create your first Mock API project to define endpoints, switch scenarios in 1 click, render Thai/English Faker templates, and inspect live requests.
          </p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={() => setShowNewProject(true)}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
            >
              + Create First Project
            </button>
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              Import JSON Bundle
            </button>
          </div>
        </main>
      ) : (
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left Sidebar: Endpoints */}
          <aside className="border-b border-slate-800 bg-slate-900/40 p-4 lg:col-span-3 lg:border-r lg:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Endpoints ({endpoints.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowNewEndpoint((v) => !v)}
                className="rounded-md bg-slate-800 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-slate-700"
              >
                {showNewEndpoint ? "Cancel" : "+ Endpoint"}
              </button>
            </div>

            {showNewEndpoint && (
              <form
                onSubmit={handleCreateEndpoint}
                className="mb-4 space-y-2 rounded-lg border border-slate-800 bg-slate-900 p-3"
              >
                <div className="flex gap-2">
                  <select
                    value={newEpMethod}
                    onChange={(e) => setNewEpMethod(e.target.value as HttpMethod)}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100"
                  >
                    {HTTP_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={newEpPath}
                    onChange={(e) => setNewEpPath(e.target.value)}
                    placeholder="/users/:id"
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-100"
                  />
                </div>
                <input
                  value={newEpName}
                  onChange={(e) => setNewEpName(e.target.value)}
                  placeholder="Endpoint name (optional)"
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  className="w-full rounded bg-emerald-600 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                >
                  Create Endpoint
                </button>
              </form>
            )}

            <div className="space-y-1.5">
              {endpoints.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                  No endpoints yet. Add one above or send a request and click Create Endpoint from a 404 log!
                </p>
              ) : (
                endpoints.map((ep) => {
                  const isSelected = ep.id === selectedEndpointId;
                  return (
                    <div
                      key={ep.id}
                      onClick={() => setSelectedEndpointId(ep.id)}
                      className={`group cursor-pointer rounded-lg border p-2.5 transition ${
                        isSelected
                          ? "border-emerald-500/50 bg-emerald-500/10"
                          : "border-slate-800/80 bg-slate-900/50 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${METHOD_BADGE[ep.method]}`}
                          >
                            {ep.method}
                          </span>
                          <span className="truncate font-mono text-xs text-slate-100">
                            {ep.pathPattern}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleEndpointEnabled(ep);
                          }}
                          title={ep.enabled ? "Disable endpoint" : "Enable endpoint"}
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            ep.enabled ? "bg-emerald-400" : "bg-slate-600"
                          }`}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="truncate">{ep.name}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteEndpoint(ep);
                          }}
                          className="text-rose-400 opacity-0 transition group-hover:opacity-100 hover:text-rose-300"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Main Workspace */}
          <section className="flex flex-col p-5 lg:col-span-9">
            {/* Tabs */}
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex gap-2">
                {(
                  [
                    ["scenarios", "Scenarios"],
                    ["try-it", "Try It & cURL"],
                    ["inspector", `Live Inspector (${logs.length})`],
                  ] as const
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                      activeTab === tabId
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {selectedEndpoint && (
                <div className="hidden font-mono text-xs text-slate-400 sm:block">
                  {selectedEndpoint.method} /m/{selectedProject.slug}
                  {selectedEndpoint.pathPattern}
                </div>
              )}
            </div>

            {/* TAB 1: SCENARIOS */}
            {activeTab === "scenarios" && (
              !selectedEndpoint ? (
                <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-sm text-slate-500">
                  Select or create an endpoint on the left to configure response scenarios.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                  {/* Scenario List */}
                  <div className="space-y-2 xl:col-span-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                        Scenarios ({scenarios.length})
                      </h3>
                      <button
                        type="button"
                        onClick={handleAddScenario}
                        className="rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-slate-700"
                      >
                        + Add Scenario
                      </button>
                    </div>

                    {scenarios.map((sc) => {
                      const isActive = selectedEndpoint.activeScenarioId === sc.id;
                      const isSelected = sc.id === selectedScenarioId;
                      return (
                        <div
                          key={sc.id}
                          onClick={() => setSelectedScenarioId(sc.id)}
                          className={`cursor-pointer rounded-lg border p-3 transition ${
                            isSelected
                              ? "border-emerald-500/60 bg-slate-900"
                              : "border-slate-800 bg-slate-900/40 hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium text-white">
                              {sc.name}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-slate-300">
                              {sc.statusCode}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-slate-400">
                              delay: {sc.delayMs}ms
                            </span>
                            <div className="flex items-center gap-2">
                              {isActive ? (
                                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                  ACTIVE
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetActiveScenario(sc.id);
                                  }}
                                  className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-200 hover:bg-emerald-600 hover:text-white"
                                >
                                  Set Active
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteScenario(sc.id);
                                }}
                                className="text-[11px] text-rose-400 hover:text-rose-300"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Scenario Editor */}
                  <div className="xl:col-span-8">
                    {!selectedScenario ? (
                      <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                        Select a scenario to edit its status, delay, headers, and dynamic template body.
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSaveScenario}
                        className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <label className="block sm:col-span-1">
                            <span className="text-xs text-slate-400">Name</span>
                            <input
                              required
                              value={scName}
                              onChange={(e) => setScName(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                            />
                          </label>
                          <label className="block">
                            <span className="text-xs text-slate-400">Status Code</span>
                            <input
                              type="number"
                              min={100}
                              max={599}
                              required
                              value={scStatus}
                              onChange={(e) => setScStatus(Number(e.target.value))}
                              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-sm text-white"
                            />
                          </label>
                          <label className="block">
                            <span className="text-xs text-slate-400">Delay (ms)</span>
                            <input
                              type="number"
                              min={0}
                              max={30000}
                              required
                              value={scDelay}
                              onChange={(e) => setScDelay(Number(e.target.value))}
                              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-sm text-white"
                            />
                          </label>
                        </div>

                        <label className="block">
                          <span className="text-xs text-slate-400">
                            Response Headers (one `key: value` per line)
                          </span>
                          <textarea
                            rows={3}
                            value={scHeadersText}
                            onChange={(e) => setScHeadersText(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-100"
                          />
                        </label>

                        <div>
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-slate-400">
                              Response Body (Dynamic Templates & Faker th/en)
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {TEMPLATE_SNIPPETS.map((chip) => (
                                <button
                                  key={chip.token}
                                  type="button"
                                  onClick={() => setScBody((prev) => `${prev}${chip.token}`)}
                                  className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 hover:bg-slate-700"
                                >
                                  +{chip.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <textarea
                            rows={10}
                            value={scBody}
                            onChange={(e) => setScBody(e.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-100"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="submit"
                            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            Save Scenario
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )
            )}

            {/* TAB 2: TRY IT & CURL */}
            {activeTab === "try-it" && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <form
                  onSubmit={handleRunTryIt}
                  className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 xl:col-span-6"
                >
                  <div className="flex gap-2">
                    <select
                      value={tryMethod}
                      onChange={(e) => setTryMethod(e.target.value as HttpMethod)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-white"
                    >
                      {HTTP_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <input
                      value={tryPath}
                      onChange={(e) => setTryPath(e.target.value)}
                      placeholder="/users/42"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      value={tryQuery}
                      onChange={(e) => setTryQuery(e.target.value)}
                      placeholder="Query string (e.g. page=1&lang=th)"
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white"
                    />
                    <input
                      value={tryScenarioOverride}
                      onChange={(e) => setTryScenarioOverride(e.target.value)}
                      placeholder="x-mock-scenario override (optional)"
                      list="scenario-override-list"
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-white"
                    />
                    <datalist id="scenario-override-list">
                      {scenarios.map((s) => (
                        <option key={s.id} value={s.name} />
                      ))}
                    </datalist>
                  </div>

                  <label className="block">
                    <span className="text-xs text-slate-400">Request Headers</span>
                    <textarea
                      rows={3}
                      value={tryHeadersText}
                      onChange={(e) => setTryHeadersText(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-100"
                    />
                  </label>

                  {tryMethod !== "GET" && tryMethod !== "HEAD" && (
                    <label className="block">
                      <span className="text-xs text-slate-400">Request Body</span>
                      <textarea
                        rows={5}
                        value={tryBody}
                        onChange={(e) => setTryBody(e.target.value)}
                        placeholder='{"name":"Somchai"}'
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 font-mono text-xs text-slate-100"
                      />
                    </label>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={tryLoading}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {tryLoading ? "Sending..." : "Send Request"}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyCurl}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                    >
                      {copiedCurl ? "Copied cURL!" : "Copy cURL"}
                    </button>
                  </div>

                  <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono text-[11px] text-slate-400">
                    {curlCommand}
                  </pre>
                </form>

                {/* Live Response Viewer */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 xl:col-span-6">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                      Response
                    </h3>
                    {tryResponse && (
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            tryResponse.status < 400
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {tryResponse.status}
                        </span>
                        <span className="text-slate-400">
                          {tryResponse.durationMs}ms
                        </span>
                      </div>
                    )}
                  </div>

                  {!tryResponse ? (
                    <p className="py-12 text-center text-xs text-slate-500">
                      Click Send Request to hit /m/{selectedProject.slug} live.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <pre className="max-h-72 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-emerald-200">
                        {prettyPrintBody(tryResponse.body)}
                      </pre>
                      <details className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs">
                        <summary className="cursor-pointer text-slate-400">
                          Response Headers ({Object.keys(tryResponse.headers).length})
                        </summary>
                        <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-slate-300">
                          {formatKeyValueLines(tryResponse.headers)}
                        </pre>
                      </details>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: LIVE REQUEST INSPECTOR */}
            {activeTab === "inspector" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={autoRefreshLogs}
                      onChange={(e) => setAutoRefreshLogs(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-900"
                    />
                    Auto-refresh every 2.5s
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => loadLogs(selectedProject.id)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-200 hover:bg-slate-800"
                    >
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={handleClearLogs}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs text-rose-300 hover:bg-rose-500/20"
                    >
                      Clear Logs
                    </button>
                  </div>
                </div>

                {logs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-xs text-slate-500">
                    No requests logged yet for /m/{selectedProject.slug}. Send a request via Try It or curl!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {logs.map((log) => {
                      const isExpanded = expandedLogId === log.id;
                      return (
                        <div
                          key={log.id}
                          className="rounded-lg border border-slate-800 bg-slate-900/60 p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedLogId(isExpanded ? null : log.id)
                              }
                              className="flex items-center gap-2 text-left"
                            >
                              <span
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${METHOD_BADGE[log.method]}`}
                              >
                                {log.method}
                              </span>
                              <span className="font-mono text-xs text-white">
                                {log.path}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                  log.matched
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-amber-500/20 text-amber-300"
                                }`}
                              >
                                {log.responseStatus} {log.matched ? "MATCHED" : "404 MISS"}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {log.durationMs}ms
                              </span>
                            </button>

                            <div className="flex items-center gap-2">
                              {!log.matched && (
                                <button
                                  type="button"
                                  onClick={() => handleCreateEndpointFromLog(log)}
                                  className="rounded-md bg-amber-500/20 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-500/30"
                                >
                                  + Create Endpoint
                                </button>
                              )}
                              <span className="font-mono text-[10px] text-slate-500">
                                {new Date(log.createdAt).toLocaleTimeString()}
                              </span>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-800 pt-3 md:grid-cols-2">
                              <div>
                                <p className="mb-1 text-[11px] font-semibold text-slate-400">
                                  Request Headers & Body
                                </p>
                                <pre className="max-h-48 overflow-auto rounded bg-slate-950 p-2 font-mono text-[11px] text-slate-300">
                                  {JSON.stringify(
                                    { query: log.query, headers: log.headers, body: log.body },
                                    null,
                                    2,
                                  )}
                                </pre>
                              </div>
                              <div>
                                <p className="mb-1 text-[11px] font-semibold text-slate-400">
                                  Response Body
                                </p>
                                <pre className="max-h-48 overflow-auto rounded bg-slate-950 p-2 font-mono text-[11px] text-emerald-200">
                                  {prettyPrintBody(log.responseBody)}
                                </pre>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* New Project Modal */}
      {showNewProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-md space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
          >
            <h2 className="text-base font-semibold text-white">New Mock Project</h2>
            <label className="block">
              <span className="text-xs text-slate-400">Project Slug (URL: /m/:slug/...)</span>
              <input
                required
                value={newProjectSlug}
                onChange={(e) => setNewProjectSlug(e.target.value)}
                placeholder="demo-shop"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-400">Project Name</span>
              <input
                required
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="Demo Shop API"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-400">Description</span>
              <input
                value={newProjectDesc}
                onChange={(e) => setNewProjectDesc(e.target.value)}
                placeholder="Optional description"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProject(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import JSON Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleImportProject}
            className="w-full max-w-lg space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-5 shadow-2xl"
          >
            <h2 className="text-base font-semibold text-white">Import Project JSON</h2>
            <label className="block">
              <span className="text-xs text-slate-400">
                Slug Override (optional — leave blank to use exported slug)
              </span>
              <input
                value={importSlugOverride}
                onChange={(e) => setImportSlugOverride(e.target.value)}
                placeholder="my-imported-api"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-400">Parrot Export JSON</span>
              <textarea
                required
                rows={8}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                placeholder='{"version":"1.0","project":{"slug":"..."},...}'
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-xs text-slate-100"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Import Project
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
