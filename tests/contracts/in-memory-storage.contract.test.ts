import { InMemoryStorageAdapter } from "@/infrastructure/adapters";
import { runStoragePortContractTests } from "./storage-port.contract";

runStoragePortContractTests("InMemoryStorageAdapter", async () => ({
  storage: new InMemoryStorageAdapter(),
}));
