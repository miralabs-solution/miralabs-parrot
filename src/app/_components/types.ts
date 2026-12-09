import type { HttpMethod } from "@/core/domain";

export interface ProjectDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface EndpointDto {
  id: string;
  projectId: string;
  method: HttpMethod;
  pathPattern: string;
  name: string;
  enabled: boolean;
  activeScenarioId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScenarioDto {
  id: string;
  endpointId: string;
  name: string;
  statusCode: number;
  delayMs: number;
  headers: Record<string, string>;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface RequestLogDto {
  id: string;
  projectId: string;
  endpointId: string | null;
  scenarioId: string | null;
  method: HttpMethod;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: string | null;
  responseStatus: number;
  responseBody: string;
  durationMs: number;
  matched: boolean;
  createdAt: string;
}
