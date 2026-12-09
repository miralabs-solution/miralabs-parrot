import crypto from "node:crypto";
import type { ClockPort, IdGeneratorPort } from "@/core/ports";

export class SystemClockAdapter implements ClockPort {
  now(): Date {
    return new Date();
  }
}

export class CryptoIdGeneratorAdapter implements IdGeneratorPort {
  generate(): string {
    return crypto.randomUUID();
  }
}
