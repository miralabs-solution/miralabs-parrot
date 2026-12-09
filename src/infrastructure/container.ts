import { APP_METADATA, type AppMetadata } from "@/core/domain";

export interface AppContainer {
  readonly metadata: AppMetadata;
}

/**
 * Composition root for wiring infrastructure adapters into core use cases.
 * Extended in Ticket #5 with swappable storage drivers (memory | libsql).
 */
export function createContainer(): AppContainer {
  return {
    metadata: APP_METADATA,
  };
}
