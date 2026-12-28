import { giaPha } from "@/utils/gia-pha";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";

import KinshipFinder from "@/components/KinshipFinder";

export const metadata = {
  title: "Xưng hô",
};

export default async function KinshipPage() {
  const shown = await giaPha();
  return (
    <main className="w-full min-w-0 flex-1">
      <KinshipFinder
        persons={shown.persons}
        relationships={normalizeFamilyRelationships(
          shown.relationships,
          new Map(shown.persons.map((p) => [p.id, p])),
        )}
      />
    </main>
  );
}
