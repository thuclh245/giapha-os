"use server";

import { getProfile, getSupabase } from "@/utils/supabase/queries";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function deleteMemberProfile(memberId: string) {
  const profile = await getProfile();
  const supabase = await getSupabase();

  if (profile?.role !== "admin" && profile?.role !== "editor") {
    return {
      error: "Bạn không có quyền xóa hồ sơ.",
    };
  }

  // Người còn con thì phải giữ lại, nếu không cả nhánh bên dưới bị rời khỏi cây.
  const { data: children, error: childrenError } = await supabase
    .from("relationships")
    .select("id")
    .eq("person_a", memberId)
    .in("type", ["biological_child", "adopted_child"])
    .limit(1);

  if (childrenError) {
    console.error("Error checking relationships:", childrenError);
    return { error: "Lỗi kiểm tra mối quan hệ gia đình." };
  }

  if (children.length > 0) {
    return { error: "Người này còn con trong gia phả nên chưa xóa được." };
  }

  // Quan hệ với cha mẹ, vợ chồng được cơ sở dữ liệu gỡ theo hồ sơ.
  const { error: deleteError } = await supabase
    .from("persons")
    .delete()
    .eq("id", memberId)
    .select("id")
    .single();

  if (deleteError) {
    console.error("Error deleting person:", deleteError);
    return { error: "Chưa xóa được hồ sơ. Hãy thử lại." };
  }

  revalidatePath("/dashboard/members");
  redirect("/dashboard/members");
}
