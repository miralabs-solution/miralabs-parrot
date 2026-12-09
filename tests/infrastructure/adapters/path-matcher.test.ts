import { describe, expect, it } from "vitest";
import { PathMatcherAdapter } from "@/infrastructure/adapters/path-matcher";

describe("PathMatcherAdapter", () => {
  const matcher = new PathMatcherAdapter();

  describe("match", () => {
    it("matches static routes and root path", () => {
      expect(matcher.match("/", "/")).toEqual({ matched: true, params: {} });
      expect(matcher.match("/users/me", "/users/me")).toEqual({
        matched: true,
        params: {},
      });
      expect(matcher.match("/users/me", "/users/me/")).toEqual({
        matched: true,
        params: {},
      });
      expect(matcher.match("/users/me", "/users/other")).toBeNull();
    });

    it("extracts dynamic path parameters and decodes URI components", () => {
      expect(matcher.match("/users/:id", "/users/42")).toEqual({
        matched: true,
        params: { id: "42" },
      });

      expect(
        matcher.match(
          "/users/:userId/orders/:orderId",
          "/users/u-100/orders/ord%2099",
        ),
      ).toEqual({
        matched: true,
        params: { userId: "u-100", orderId: "ord 99" },
      });

      expect(matcher.match("/users/:id", "/users/42/extra")).toBeNull();
    });

    it("matches catch-all wildcard routes", () => {
      expect(matcher.match("/files/*", "/files/docs/2026/report.pdf")).toEqual({
        matched: true,
        params: { "*": "docs/2026/report.pdf" },
      });

      expect(matcher.match("/files/*", "/files")).toEqual({
        matched: true,
        params: { "*": "" },
      });

      expect(matcher.match("/files/*", "/images/logo.png")).toBeNull();
    });
  });

  describe("findBestMatch", () => {
    it("prioritizes static > param > wildcard regardless of registration order", () => {
      const candidates = [
        { id: "wildcard", pathPattern: "/users/*" },
        { id: "param", pathPattern: "/users/:id" },
        { id: "static", pathPattern: "/users/me" },
      ];

      expect(matcher.findBestMatch(candidates, "/users/me")).toEqual({
        item: { id: "static", pathPattern: "/users/me" },
        params: {},
      });

      expect(matcher.findBestMatch(candidates, "/users/123")).toEqual({
        item: { id: "param", pathPattern: "/users/:id" },
        params: { id: "123" },
      });

      expect(matcher.findBestMatch(candidates, "/users/123/settings")).toEqual({
        item: { id: "wildcard", pathPattern: "/users/*" },
        params: { "*": "123/settings" },
      });
    });

    it("prefers more specific nested param routes over shallow wildcards", () => {
      const candidates = [
        { id: "catch-all", pathPattern: "/api/*" },
        { id: "nested-param", pathPattern: "/api/users/:id/profile" },
      ];

      expect(
        matcher.findBestMatch(candidates, "/api/users/99/profile"),
      ).toEqual({
        item: { id: "nested-param", pathPattern: "/api/users/:id/profile" },
        params: { id: "99" },
      });
    });

    it("returns null when no candidate matches", () => {
      const candidates = [{ id: "health", pathPattern: "/health" }];
      expect(matcher.findBestMatch(candidates, "/metrics")).toBeNull();
    });
  });
});
