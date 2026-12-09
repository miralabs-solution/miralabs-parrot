import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APP_METADATA } from "@/core/domain";
import { createContainer } from "@/infrastructure/container";

const ROOT_DIR = path.resolve(__dirname, "../..");

function collectTypeScriptFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTypeScriptFiles(fullPath));
    } else if (entry.isFile() && /\.tsx?$/.test(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

describe("Project Scaffold & Clean Architecture Harness", () => {
  it("defines the required Clean Architecture directories and container entrypoint", () => {
    const requiredPaths = [
      "src/core/domain",
      "src/core/ports",
      "src/core/use-cases",
      "src/infrastructure/adapters",
      "src/infrastructure/container.ts",
    ];

    for (const relativePath of requiredPaths) {
      const fullPath = path.join(ROOT_DIR, relativePath);
      expect(fs.existsSync(fullPath), `Expected ${relativePath} to exist`).toBe(true);
    }
  });

  it("resolves @/* TypeScript path aliases for core domain metadata and DI container", () => {
    expect(APP_METADATA.name).toBe("miralabs-parrot");
    expect(APP_METADATA.displayName).toBe("Parrot Studio");
    expect(APP_METADATA.version).toMatch(/^\d+\.\d+\.\d+$/);

    const container = createContainer();
    expect(container.metadata).toEqual(APP_METADATA);
  });

  it("enforces Clean Architecture boundary: src/core has zero framework or infrastructure imports", () => {
    const coreDir = path.join(ROOT_DIR, "src/core");
    const coreFiles = collectTypeScriptFiles(coreDir);

    expect(coreFiles.length).toBeGreaterThan(0);

    const forbiddenImportPatterns = [
      /from\s+["']next(?:\/[^"']*)?["']/,
      /from\s+["']react(?:\/[^"']*)?["']/,
      /from\s+["']drizzle-orm(?:\/[^"']*)?["']/,
      /from\s+["']@libsql\/client["']/,
      /from\s+["']@\/infrastructure(?:\/[^"']*)?["']/,
      /from\s+["']@\/app(?:\/[^"']*)?["']/,
    ];

    for (const filePath of coreFiles) {
      const content = fs.readFileSync(filePath, "utf-8");
      const relativeFile = path.relative(ROOT_DIR, filePath);

      for (const pattern of forbiddenImportPatterns) {
        expect(
          pattern.test(content),
          `Clean Architecture violation in ${relativeFile}: matched forbidden import ${pattern}`,
        ).toBe(false);
      }
    }
  });
});
