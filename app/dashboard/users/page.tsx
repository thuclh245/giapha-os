import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { docHet, giaPha } from "@/utils/gia-pha";
import AdminUserList from "@/components/AdminUserList";
import { AdminUserData } from "@/types";
import { getProfile, getSupabase } from "@/utils/supabase/queries";
import { redirect } from "next/navigation";

export default async function AdminUsersPage() {
  const profile = await getProfile();
  const isAdmin = profile?.is_active && profile.role === "admin";

  if (!isAdmin) {
    redirect("/dashboard");
  }

  const supabase = await getSupabase();

  const typedUsers = await docHet<AdminUserData>((from, to) =>
    supabase
      .rpc("get_admin_users", {}, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );

  const { persons, relationships: raw } = await giaPha();
  const relationships = normalizeFamilyRelationships(
    raw,
    new Map(persons.map((p) => [p.id, p])),
  );
  return (
    <AdminUserList
      people={persons}
      links={relationships}
      initialUsers={typedUsers}
      currentUserId={profile.id}
    />
  );
}
