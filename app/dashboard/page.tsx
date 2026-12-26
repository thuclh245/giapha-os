import { giaPha, viecHo } from "@/utils/gia-pha";
import Nha from "@/components/trang-chu/Nha";

export default async function DashboardLaunchpad({
  searchParams,
}: {
  searchParams: Promise<{ chieu?: string }>;
}) {
  const [{ persons, relationships }, events, params] = await Promise.all([
    giaPha(),
    viecHo(),
    searchParams,
  ]);
  return (
    <Nha
      people={persons}
      relationships={relationships}
      events={events}
      show={params.chieu !== undefined}
    />
  );
}
