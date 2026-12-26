import TrangViec from "@/components/chung/TrangViec";
import DataImportExport from "@/components/DataImportExport";
import { getProfile } from "@/utils/supabase/queries";
import { redirect } from "next/navigation";

export default async function DataManagementPage() {
  const profile = await getProfile();

  if (profile?.role !== "admin") {
    redirect("/dashboard");
  }

  return (
    <TrangViec ten="Sao lưu và phục hồi">
      <DataImportExport />
    </TrangViec>
  );
}
