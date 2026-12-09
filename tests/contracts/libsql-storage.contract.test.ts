import { LibSqlStorageAdapter } from "@/infrastructure/adapters";
import { runStoragePortContractTests } from "./storage-port.contract";

runStoragePortContractTests("LibSqlStorageAdapter (:memory:)", async () => {
  const storage = await LibSqlStorageAdapter.create({ url: ":memory:" });
  return {
    storage,
    cleanup: async () => {
      await storage.close();
    },
  };
});
