import { describe, expect, it } from "vitest";
import type { TemplateContext } from "@/core/ports";
import { TemplateEngineAdapter } from "@/infrastructure/adapters/template-engine";

describe("TemplateEngineAdapter", () => {
  const engine = new TemplateEngineAdapter();

  const baseContext: TemplateContext = {
    params: { id: "usr_42", role: "admin" },
    query: { lang: "th", page: "2" },
    headers: {
      "X-Request-Id": "req-999",
      "Content-Type": "application/json",
    },
    body: {
      customer: {
        name: "Somchai",
        tier: "gold",
      },
      items: [{ sku: "SKU-001", qty: 3 }],
    },
  };

  it("interpolates params, query, headers (case-insensitive), and nested body paths", () => {
    const template = JSON.stringify({
      id: "{{params.id}}",
      lang: "{{ query.lang }}",
      requestId: "{{headers.x-request-id}}",
      customerName: "{{body.customer.name}}",
      firstSku: "{{body.items.0.sku}}",
      firstQty: "{{body.items.0.qty}}",
    });

    const rendered = JSON.parse(engine.render(template, baseContext));
    expect(rendered).toEqual({
      id: "usr_42",
      lang: "th",
      requestId: "req-999",
      customerName: "Somchai",
      firstSku: "SKU-001",
      firstQty: "3",
    });
  });

  it("parses JSON string bodies automatically when resolving {{body.*}}", () => {
    const rendered = engine.render("Hello {{body.user.email}}", {
      ...baseContext,
      body: JSON.stringify({ user: { email: "dev@miralabs.io" } }),
    });

    expect(rendered).toBe("Hello dev@miralabs.io");
  });

  it("supports Faker in both English (default/en) and Thai (th) locales", () => {
    const enResult = engine.render(
      "{{faker.person.fullName}}|{{faker.en.internet.email}}|{{faker.string.uuid}}",
      baseContext,
    );
    const [enName, enEmail, uuid] = enResult.split("|");

    expect(enName).toBeTruthy();
    expect(enName).not.toContain("{{");
    expect(enEmail).toContain("@");
    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const thName = engine.render("{{faker.th.person.fullName}}", baseContext);
    expect(thName).toBeTruthy();
    expect(thName).not.toContain("{{");
    // Thai Unicode range check (\u0E00-\u0E7F)
    expect(thName).toMatch(/[\u0E00-\u0E7F]/);
  });

  it("renders response headers using the same template context", () => {
    const headers = engine.renderHeaders(
      {
        "x-echo-id": "{{params.id}}",
        "x-trace-id": "{{headers.x-request-id}}",
        "x-static": "parrot",
      },
      baseContext,
    );

    expect(headers).toEqual({
      "x-echo-id": "usr_42",
      "x-trace-id": "req-999",
      "x-static": "parrot",
    });
  });

  it("safely preserves unknown, missing, or disallowed tokens without throwing", () => {
    const template =
      "{{params.missing}}|{{body.nope.deep}}|{{faker.constructor.name}}|{{faker.unknown.fn}}|{{unknown.expr}}";
    const rendered = engine.render(template, baseContext);

    expect(rendered).toBe(template);
  });
});
