import { giaPha } from "@/utils/gia-pha";
import MemberDetailContent from "@/context/MemberDetailContent";
import { getProfile, getSupabase } from "@/utils/supabase/queries";

import { notFound, redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function MemberDetailPage({ params }: PageProps) {
  const { id } = await params;

  const profile = await getProfile();

  const isAdmin = profile?.role === "admin";
  if (!profile?.is_active)
    redirect(
      "/dashboard/members?view=hall&id=" +
        encodeURIComponent(id) +
        "&memberModalId=" +
        encodeURIComponent(id),
    );
  const shown = await giaPha(true);
  const { canEdit } = shown;
  const person = shown.persons.find((p) => p.id === id);
  if (!person) notFound();
  const supabase = await getSupabase();
  let privateData = null;
  if (isAdmin || profile.person_id === id) {
    // Bảng riêng chỉ mở cho quản trị viên. Chính chủ đọc qua hàm riêng của mình.
    const { data, error } = isAdmin
      ? await supabase
          .from("person_details_private")
          .select("phone_number,occupation,current_residence")
          .eq("person_id", id)
          .maybeSingle()
      : await supabase.rpc("ho_so_cua_toi");
    if (error) throw new Error("Không tải được thông tin riêng.");
    privateData = data && {
      phone_number: data.phone_number,
      occupation: data.occupation,
      current_residence: data.current_residence,
    };
  }

  return (
    <main className="w-full min-w-0">
      <MemberDetailContent
        key={person.id}
        person={person}
        persons={shown.persons}
        relationships={shown.relationships}
        privateData={privateData}
        isAdmin={isAdmin}
        canEdit={canEdit}
      />
    </main>
  );
}
