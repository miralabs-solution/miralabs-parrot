export interface AppMetadata {
  readonly name: string;
  readonly displayName: string;
  readonly version: string;
  readonly description: string;
}

export const APP_METADATA: AppMetadata = {
  name: "miralabs-parrot",
  displayName: "Parrot Studio",
  version: "0.1.0",
  description: "Plug-and-play Mock API Studio built with Clean Architecture.",
};

export * from "./errors";
export * from "./validators";
export * from "./entities";
