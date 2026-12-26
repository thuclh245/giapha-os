import { giaPha } from "@/utils/gia-pha";
import { homNayVN } from "@/utils/lich-viet/viec-ho";
import FamilyStats from "@/components/FamilyStats";

export const metadata = {
  title: "Thống kê gia phả",
};

export default async function StatsPage() {
  const shown = await giaPha();
  return (
    <main className="min-w-0 w-full">
      <FamilyStats
        year={homNayVN().getFullYear()}
        persons={shown.persons}
        relationships={shown.relationships}
      />
    </main>
  );
}
