import type {
  ClockPort,
  IdGeneratorPort,
  PathMatcherPort,
  StoragePort,
  TemplateEnginePort,
} from "@/core/ports";

export interface UseCaseDependencies {
  readonly storage: StoragePort;
  readonly pathMatcher: PathMatcherPort;
  readonly templateEngine: TemplateEnginePort;
  readonly clock: ClockPort;
  readonly idGenerator: IdGeneratorPort;
}
