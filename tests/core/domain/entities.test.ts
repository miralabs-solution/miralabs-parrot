import { describe, expect, it } from "vitest";
import {
  HTTP_METHODS,
  ValidationError,
  createEndpointEntity,
  createProjectEntity,
  createRequestLogEntity,
  createScenarioEntity,
  normalizeHttpMethod,
  normalizePathPattern,
  normalizeSlug,
  validateDelayMs,
  validateStatusCode,
} from "@/core/domain";

const FIXED_DATE = new Date("2026-01-01T00:00:00.000Z");

describe("Domain Validators", () => {
  describe("normalizeSlug", () => {
    it("normalizes uppercase and surrounding spaces into a valid slug", () => {
      expect(normalizeSlug("  My-Demo-API  ")).toBe("my-demo-api");
      expect(normalizeSlug("shop_v1")).toBe("shop-v1");
    });

    it("rejects empty, too-short, or non-alphanumeric slugs", () => {
      expect(() => normalizeSlug("")).toThrow(ValidationError);
      expect(() => normalizeSlug("a")).toThrow(ValidationError);
      expect(() => normalizeSlug("   ")).toThrow(ValidationError);
      expect(() => normalizeSlug("bad/slug!")).toThrow(ValidationError);
      expect(() => normalizeSlug("-leading-dash")).toThrow(ValidationError);
      expect(() => normalizeSlug("trailing-dash-")).toThrow(ValidationError);
    });
  });

  describe("normalizeHttpMethod", () => {
    it("accepts all supported HTTP methods case-insensitively", () => {
      for (const method of HTTP_METHODS) {
        expect(normalizeHttpMethod(method.toLowerCase())).toBe(method);
      }
    });

    it("rejects unsupported HTTP methods", () => {
      expect(() => normalizeHttpMethod("CONNECT")).toThrow(ValidationError);
      expect(() => normalizeHttpMethod("INVALID")).toThrow(ValidationError);
    });
  });

  describe("normalizePathPattern", () => {
    it("ensures leading slash, collapses duplicate slashes, and trims trailing slash", () => {
      expect(normalizePathPattern("users/:id")).toBe("/users/:id");
      expect(normalizePathPattern("/users///:id/")).toBe("/users/:id");
      expect(normalizePathPattern("/")).toBe("/");
      expect(normalizePathPattern("  /api/v1/orders/  ")).toBe("/api/v1/orders");
    });

    it("rejects empty path or paths containing whitespace or query strings", () => {
      expect(() => normalizePathPattern("")).toThrow(ValidationError);
      expect(() => normalizePathPattern("   ")).toThrow(ValidationError);
      expect(() => normalizePathPattern("/users?active=true")).toThrow(ValidationError);
      expect(() => normalizePathPattern("/users /profile")).toThrow(ValidationError);
    });
  });

  describe("validateStatusCode", () => {
    it("accepts valid HTTP status codes (100-599)", () => {
      expect(validateStatusCode(200)).toBe(200);
      expect(validateStatusCode(201)).toBe(201);
      expect(validateStatusCode(404)).toBe(404);
      expect(validateStatusCode(599)).toBe(599);
    });

    it("rejects out-of-range or non-integer status codes", () => {
      expect(() => validateStatusCode(99)).toThrow(ValidationError);
      expect(() => validateStatusCode(600)).toThrow(ValidationError);
      expect(() => validateStatusCode(200.5)).toThrow(ValidationError);
      expect(() => validateStatusCode(Number.NaN)).toThrow(ValidationError);
    });
  });

  describe("validateDelayMs", () => {
    it("accepts non-negative integer delays up to 30000ms", () => {
      expect(validateDelayMs(0)).toBe(0);
      expect(validateDelayMs(250)).toBe(250);
      expect(validateDelayMs(30_000)).toBe(30_000);
    });

    it("rejects negative, fractional, or excessive delays", () => {
      expect(() => validateDelayMs(-1)).toThrow(ValidationError);
      expect(() => validateDelayMs(30_001)).toThrow(ValidationError);
      expect(() => validateDelayMs(10.5)).toThrow(ValidationError);
    });
  });
});

describe("Domain Entity Factories", () => {
  it("creates a valid Project entity with trimmed fields and normalized slug", () => {
    const project = createProjectEntity({
      id: "proj_1",
      slug: "Demo-Shop",
      name: "  Demo Shop API  ",
      description: "  Mock e-commerce backend  ",
      now: FIXED_DATE,
    });

    expect(project).toEqual({
      id: "proj_1",
      slug: "demo-shop",
      name: "Demo Shop API",
      description: "Mock e-commerce backend",
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });

  it("rejects Project with empty name", () => {
    expect(() =>
      createProjectEntity({
        id: "proj_1",
        slug: "demo-shop",
        name: "   ",
        now: FIXED_DATE,
      }),
    ).toThrow(ValidationError);
  });

  it("creates a valid Endpoint entity with defaults", () => {
    const endpoint = createEndpointEntity({
      id: "ep_1",
      projectId: "proj_1",
      method: "post",
      pathPattern: "users/:id/orders/",
      name: "Create User Order",
      now: FIXED_DATE,
    });

    expect(endpoint).toEqual({
      id: "ep_1",
      projectId: "proj_1",
      method: "POST",
      pathPattern: "/users/:id/orders",
      name: "Create User Order",
      enabled: true,
      activeScenarioId: null,
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });

  it("creates a valid Scenario entity with default JSON content-type header when omitted", () => {
    const scenario = createScenarioEntity({
      id: "sc_1",
      endpointId: "ep_1",
      name: "Success 200",
      statusCode: 200,
      delayMs: 120,
      headers: { "x-custom": "parrot" },
      body: '{"ok":true}',
      now: FIXED_DATE,
    });

    expect(scenario).toEqual({
      id: "sc_1",
      endpointId: "ep_1",
      name: "Success 200",
      statusCode: 200,
      delayMs: 120,
      headers: { "x-custom": "parrot" },
      body: '{"ok":true}',
      createdAt: FIXED_DATE,
      updatedAt: FIXED_DATE,
    });
  });

  it("creates a RequestLog entity for matched and unmatched (404) requests", () => {
    const log = createRequestLogEntity({
      id: "log_1",
      projectId: "proj_1",
      endpointId: null,
      scenarioId: null,
      method: "get",
      path: "/unknown/route",
      query: { page: "1" },
      headers: { accept: "application/json" },
      body: null,
      responseStatus: 404,
      responseBody: '{"error":"Not matched"}',
      durationMs: 3,
      matched: false,
      now: FIXED_DATE,
    });

    expect(log).toEqual({
      id: "log_1",
      projectId: "proj_1",
      endpointId: null,
      scenarioId: null,
      method: "GET",
      path: "/unknown/route",
      query: { page: "1" },
      headers: { accept: "application/json" },
      body: null,
      responseStatus: 404,
      responseBody: '{"error":"Not matched"}',
      durationMs: 3,
      matched: false,
      createdAt: FIXED_DATE,
    });
  });
});
