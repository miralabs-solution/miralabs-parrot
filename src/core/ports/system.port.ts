export interface ClockPort {
  now(): Date;
}

export interface IdGeneratorPort {
  generate(): string;
}
