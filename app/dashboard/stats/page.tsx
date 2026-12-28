import { MemberListProvider } from "@/context/MemberListContext";
import MemberDetailModal from "@/components/modal/MemberDetailModal";
import { withoutPrivateFields } from "@/components/lich/du-lieu";
import { giaPha } from "@/utils/gia-pha";
import { homNayVN } from "@/utils/lich-viet/viec-ho";
import FamilyStats from "@/components/FamilyStats";

export const metadata = {
  title: "Thống kê gia phả",
};

export default async function StatsPage() {
  const shown = await giaPha();
  const persons = shown.persons.map(withoutPrivateFields);
  return (
    <main className="min-w-0 w-full">
      <MemberListProvider>
        <FamilyStats year={homNayVN().getFullYear()} persons={persons} />
        <MemberDetailModal
          persons={persons}
          relationships={shown.relationships}
          fetchFullPerson
        />
      </MemberListProvider>
    </main>
  );
}
