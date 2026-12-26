import { giaPha } from "@/utils/gia-pha";
import LineageManager from "@/components/LineageManager";
import { getProfile } from "@/utils/supabase/queries";
import { redirect } from "next/navigation";

export default async function LineagePage() {
  const profile = await getProfile();

  if (profile?.role !== "admin") {
    redirect("/dashboard");
  }

  const { persons, relationships } = await giaPha(true);
  return <LineageManager persons={persons} relationships={relationships} />;
}
