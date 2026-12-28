import MemberForm from "@/components/MemberForm";
import { giaPha } from "@/utils/gia-pha";
import { getProfile } from "@/utils/supabase/queries";
import TrangViec from "@/components/chung/TrangViec";
export default async function NewMemberPage() {
  const profile = await getProfile();

  const isAdmin = profile?.role === "admin";
  const canEdit = profile?.role === "admin" || profile?.role === "editor";

  // If user cannot edit, reject access
  if (!canEdit) {
    return (
      <TrangViec
        hep
        ten="Bạn không có quyền thêm người."
        ve={["/dashboard/members", "Về cây gia phả"]}
      />
    );
  }

  const { persons, relationships } = await giaPha(true);
  return (
    <TrangViec
      hep
      ten="Thêm người"
      ve={["/dashboard/members", "Về cây gia phả"]}
    >
      <div className="the-lua">
        <MemberForm isAdmin={isAdmin} giaPha={{ persons, relationships }} />
      </div>
    </TrangViec>
  );
}
