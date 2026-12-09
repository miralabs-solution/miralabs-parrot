import { describe, expect, it } from "vitest";
import {
  TEMPLATE_SNIPPETS,
  buildCurlCommand,
  fillSamplePathParams,
  formatKeyValueLines,
  parseKeyValueLines,
} from "@/app/_lib/studio-utils";

describe("Parrot Studio UI Utilities", () => {
  describe("buildCurlCommand", () => {
    it("generates a clean GET cURL command with projectSlug and query string", () => {
      const cmd = buildCurlCommand({
        baseUrl: "http://localhost:3000",
        projectSlug: "shop-api",
        method: "GET",
        path: "/products/42",
        query: "lang=th&expand=reviews",
      });

      expect(cmd).toBe(
        "curl -X GET 'http://localhost:3000/m/shop-api/products/42?lang=th&expand=reviews'",
      );
    });

    it("includes custom headers, x-mock-scenario override, and JSON body payload", () => {
      const cmd = buildCurlCommand({
        baseUrl: "http://localhost:3000",
        projectSlug: "shop-api",
        method: "POST",
        path: "/orders",
        headers: { "content-type": "application/json", "x-api-key": "secret" },
        scenarioOverride: "Out of Stock",
        body: '{"sku":"KB-01"}',
      });

      expect(cmd).toContain("curl -X POST 'http://localhost:3000/m/shop-api/orders'");
      expect(cmd).toContain("-H 'content-type: application/json'");
      expect(cmd).toContain("-H 'x-api-key: secret'");
      expect(cmd).toContain("-H 'x-mock-scenario: Out of Stock'");
      expect(cmd).toContain(`-d '{"sku":"KB-01"}'`);
    });
  });

  describe("parseKeyValueLines & formatKeyValueLines", () => {
    it("round-trips header key: value lines and ignores blank lines", () => {
      const parsed = parseKeyValueLines(
        "content-type: application/json\n\nx-custom: hello:world\ninvalid-line\n",
      );
      expect(parsed).toEqual({
        "content-type": "application/json",
        "x-custom": "hello:world",
      });

      expect(formatKeyValueLines(parsed)).toBe(
        "content-type: application/json\nx-custom: hello:world",
      );
    });
  });

  describe("fillSamplePathParams", () => {
    it("replaces :param and * segments with sample values for Try It", () => {
      expect(fillSamplePathParams("/users/:id/orders/:orderId")).toBe(
        "/users/sample-id/orders/sample-orderId",
      );
      expect(fillSamplePathParams("/files/*")).toBe("/files/sample/path");
      expect(fillSamplePathParams("/health")).toBe("/health");
    });
  });

  it("provides curated template & Faker (th/en) helper snippets", () => {
    const tokens = TEMPLATE_SNIPPETS.map((s) => s.token);
    expect(tokens).toContain("{{params.id}}");
    expect(tokens).toContain("{{faker.th.person.fullName}}");
    expect(tokens).toContain("{{faker.en.person.fullName}}");
  });
});
