import { giaPha } from "@/utils/gia-pha";
import TrangViec from "@/components/chung/TrangViec";
import DataImportExport from "@/components/DataImportExport";
import { getProfile } from "@/utils/supabase/queries";
import { redirect } from "next/navigation";

export default async function DataManagementPage() {
  const profile = await getProfile();

  if (!profile?.is_active || profile.role !== "admin") {
    redirect("/dashboard");
  }

  const tree = await giaPha();
  return (
    <TrangViec ten="Sao lưu và phục hồi">
      <DataImportExport persons={tree.persons} />
    </TrangViec>
  );
}
