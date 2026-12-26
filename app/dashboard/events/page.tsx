import { MemberListProvider } from "@/context/MemberListContext";
import EventsList from "@/components/EventsList";
import MemberDetailModal from "@/components/modal/MemberDetailModal";
import { duLieuLich } from "@/components/lich/du-lieu";

export const metadata = { title: "Lịch họ" };
export default async function EventsPage() {
  const { relationships, ...data } = await duLieuLich(true);
  return (
    <MemberListProvider>
      <EventsList {...data} />
      <MemberDetailModal
        persons={data.persons}
        relationships={relationships}
        fetchFullPerson
      />
    </MemberListProvider>
  );
}
