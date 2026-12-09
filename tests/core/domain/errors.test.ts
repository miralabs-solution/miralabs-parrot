import { describe, expect, it } from "vitest";
import {
  ConflictError,
  DomainError,
  NotFoundError,
  ValidationError,
} from "@/core/domain";

describe("Domain Errors", () => {
  it("constructs ValidationError with code, message, and optional field details", () => {
    const err = new ValidationError("Invalid project slug", { field: "slug" });

    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(DomainError);
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.name).toBe("ValidationError");
    expect(err.code).toBe("VALIDATION_ERROR");
    expect(err.message).toBe("Invalid project slug");
    expect(err.details).toEqual({ field: "slug" });
  });

  it("constructs NotFoundError with resource context", () => {
    const err = new NotFoundError("Project", "demo-api");

    expect(err).toBeInstanceOf(DomainError);
    expect(err.name).toBe("NotFoundError");
    expect(err.code).toBe("NOT_FOUND");
    expect(err.message).toContain("Project");
    expect(err.message).toContain("demo-api");
    expect(err.details).toEqual({ resource: "Project", identifier: "demo-api" });
  });

  it("constructs ConflictError for duplicate resources", () => {
    const err = new ConflictError("Project slug already exists", { slug: "demo" });

    expect(err).toBeInstanceOf(DomainError);
    expect(err.name).toBe("ConflictError");
    expect(err.code).toBe("CONFLICT");
    expect(err.details).toEqual({ slug: "demo" });
  });
});
