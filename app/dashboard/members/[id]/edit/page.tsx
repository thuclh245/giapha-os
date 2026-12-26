import MemberForm from "@/components/MemberForm";
import { getProfile, getSupabase } from "@/utils/supabase/queries";
import TrangViec from "@/components/chung/TrangViec";
import { notFound } from "next/navigation";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditMemberPage({ params }: PageProps) {
  const { id } = await params;

  const profile = await getProfile();
  const isAdmin = profile?.role === "admin";
  const isEditor = profile?.role === "editor";
  if (!isAdmin && !isEditor) {
    return (
      <TrangViec
        hep
        ten="Bạn không có quyền sửa hồ sơ."
        ve={["/dashboard/members", "Về cây gia phả"]}
      />
    );
  }

  const supabase = await getSupabase();

  // Fetch Public Data
  const { data: person, error } = await supabase
    .from("persons")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !person) {
    notFound();
  }

  // Fetch Private Data
  let privateData = null;
  if (isAdmin) {
    const { data } = await supabase
      .from("person_details_private")
      .select("*")
      .eq("person_id", id)
      .single();
    privateData = data;
  }

  const initialData = isAdmin ? { ...person, ...privateData } : { ...person };

  return (
    <TrangViec
      hep
      ten="Sửa hồ sơ"
      ve={[`/dashboard/members/${id}`, "Về hồ sơ"]}
    >
      <div className="the-lua">
        <MemberForm
          initialData={initialData}
          isEditing={true}
          isAdmin={isAdmin}
        />
      </div>
    </TrangViec>
  );
}
