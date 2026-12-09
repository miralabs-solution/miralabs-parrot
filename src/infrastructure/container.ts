import { APP_METADATA, type AppMetadata } from "@/core/domain";
import type { StoragePort } from "@/core/ports";
import { createUseCases, type ParrotUseCases } from "@/core/use-cases";
import {
  CryptoIdGeneratorAdapter,
  InMemoryStorageAdapter,
  LibSqlStorageAdapter,
  PathMatcherAdapter,
  SystemClockAdapter,
  TemplateEngineAdapter,
} from "@/infrastructure/adapters";

export type StorageDriver = "memory" | "libsql";

export interface ContainerOptions {
  readonly storageDriver?: StorageDriver;
  readonly databaseUrl?: string;
  readonly databaseAuthToken?: string;
}

export interface AppContainer {
  readonly metadata: AppMetadata;
  readonly storageDriver: StorageDriver;
  readonly storage: StoragePort;
  readonly useCases: ParrotUseCases;
  close(): Promise<void>;
}

function resolveStorageDriver(options?: ContainerOptions): StorageDriver {
  const configured =
    options?.storageDriver ??
    (process.env.STORAGE_DRIVER as StorageDriver | undefined);
  if (configured === "libsql") return "libsql";
  if (configured === "memory") return "memory";
  // Auto-select libsql when DATABASE_URL is explicitly provided
  if (options?.databaseUrl || process.env.DATABASE_URL) {
    return "libsql";
  }
  return "memory";
}

/**
 * Composition root for wiring swappable infrastructure adapters into core use cases.
 */
export function createContainer(options?: ContainerOptions): AppContainer {
  const storageDriver = resolveStorageDriver(options);

  let storage: StoragePort;
  let closeFn: () => Promise<void> = async () => {};

  if (storageDriver === "libsql") {
    const url =
      options?.databaseUrl ?? process.env.DATABASE_URL ?? "file:./local.db";
    const authToken =
      options?.databaseAuthToken ?? process.env.DATABASE_AUTH_TOKEN;
    const libsqlAdapter = new LibSqlStorageAdapter({ url, authToken });
    storage = libsqlAdapter;
    closeFn = () => libsqlAdapter.close();
  } else {
    storage = new InMemoryStorageAdapter();
  }

  const useCases = createUseCases({
    storage,
    pathMatcher: new PathMatcherAdapter(),
    templateEngine: new TemplateEngineAdapter(),
    clock: new SystemClockAdapter(),
    idGenerator: new CryptoIdGeneratorAdapter(),
  });

  return {
    metadata: APP_METADATA,
    storageDriver,
    storage,
    useCases,
    close: closeFn,
  };
}

const globalForParrot = globalThis as unknown as {
  __parrotContainer?: AppContainer;
};

export function getContainer(): AppContainer {
  if (!globalForParrot.__parrotContainer) {
    globalForParrot.__parrotContainer = createContainer();
  }
  return globalForParrot.__parrotContainer;
}

export async function resetContainer(): Promise<void> {
  if (globalForParrot.__parrotContainer) {
    await globalForParrot.__parrotContainer.close();
    globalForParrot.__parrotContainer = undefined;
  }
}
