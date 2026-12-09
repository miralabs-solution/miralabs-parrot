import { ParrotStudio } from "@/app/_components/ParrotStudio";
import { getContainer } from "@/infrastructure/container";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const { metadata, storageDriver } = getContainer();

  return (
    <ParrotStudio
      appVersion={metadata.version}
      storageDriver={storageDriver}
    />
  );
}
