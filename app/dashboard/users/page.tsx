import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { giaPha } from "@/utils/gia-pha";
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

  // Fetch users via RPC
  const { data: users, error } = await supabase.rpc("get_admin_users");

  if (error) {
    console.error("Error fetching users:", error);
  }

  const typedUsers = (users as AdminUserData[]) || [];

  const { persons, relationships: raw } = await giaPha(true);
  const relationships = normalizeFamilyRelationships(
    raw,
    new Map(persons.map((p) => [p.id, p])),
  );
  return (
    <AdminUserList
      key={typedUsers.map((u) => u.id + (u.vai ?? "")).join(",")}
      people={persons}
      links={relationships}
      initialUsers={typedUsers}
      currentUserId={profile.id}
    />
  );
}
