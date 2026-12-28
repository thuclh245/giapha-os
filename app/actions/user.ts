"use server";

import { UserRole } from "@/types";
import { getIsAdmin, getSupabase } from "@/utils/supabase/queries";
import { revalidatePath } from "next/cache";

const denied = { error: "Bạn không có quyền quản lý tài khoản." };

export async function changeUserRole(userId: string, newRole: UserRole) {
  if (!(await getIsAdmin())) return denied;
  if (!["admin", "editor", "member"].includes(newRole))
    return { error: "Vai trò không hợp lệ." };
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_user_role", {
    target_user_id: userId,
    new_role: newRole,
  });

  if (error) {
    console.error("Failed to change user role:", error);
    return { error: "Chưa thể đổi vai trò." };
  }

  revalidatePath("/dashboard/users");
  return { success: true };
}

export async function deleteUser(userId: string) {
  if (!(await getIsAdmin())) return denied;
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("delete_user", {
    target_user_id: userId,
  });

  if (error) {
    console.error("Failed to delete user:", error);
    return { error: "Chưa thể xóa tài khoản." };
  }

  revalidatePath("/dashboard/users");
  return { success: true };
}

export async function adminCreateUser(formData: FormData) {
  if (!(await getIsAdmin())) return denied;
  const email = formData.get("email")?.toString().trim().toLowerCase();
  const password = formData.get("password");
  const role = formData.get("role")?.toString() || "member";

  if (role !== "admin" && role !== "editor" && role !== "member") {
    return { error: "Vai trò không hợp lệ." };
  }

  const isActiveStr = formData.get("is_active")?.toString();
  if (isActiveStr !== "true" && isActiveStr !== "false")
    return { error: "Trạng thái không hợp lệ." };
  const isActive = isActiveStr === "true";

  if (!email || typeof password !== "string" || !password) {
    return { error: "Email và mật khẩu là bắt buộc." };
  }
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || password.length < 6)
    return { error: "Hãy kiểm tra email và mật khẩu." };

  const supabase = await getSupabase();

  const { data, error } = await supabase.rpc("admin_create_user", {
    new_email: email,
    new_password: password,
    new_role: role,
    new_active: isActive,
  });

  if (error || !data) {
    console.error("Failed to create user:", error);
    return { error: "Chưa thể tạo tài khoản." };
  }

  revalidatePath("/dashboard/users");
  return { success: true };
}

export async function toggleUserStatus(userId: string, newStatus: boolean) {
  if (!(await getIsAdmin())) return denied;
  if (typeof newStatus !== "boolean")
    return { error: "Trạng thái không hợp lệ." };
  const supabase = await getSupabase();
  const { error } = await supabase.rpc("set_user_active_status", {
    target_user_id: userId,
    new_status: newStatus,
  });

  if (error) {
    console.error("Failed to change user status:", error);
    return { error: "Chưa thể đổi trạng thái." };
  }

  revalidatePath("/dashboard/users");
  return { success: true };
}
