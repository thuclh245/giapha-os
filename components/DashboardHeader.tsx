import config from "@/app/config";
import HeaderMenu from "./HeaderMenu";
import DanhMuc from "./khung/DanhMuc";
import NutTrinhChieu from "./khung/NutTrinhChieu";
import Link from "next/link";

import { getProfile, getSupabase, getUser } from "@/utils/supabase/queries";
export default async function DashboardHeader() {
  const [user, profile] = await Promise.all([getUser(), getProfile()]);
  const count =
    profile?.is_active && profile.role === "admin"
      ? (
          await (
            await getSupabase()
          )
            .from("dang_ky")
            .select("user_id", { count: "exact", head: true })
        ).count
      : 0;
  return (
    <header className="dau">
      <Link href="/dashboard" className="hieu">
        {config.siteName}
      </Link>
      <DanhMuc />
      <div className="phai flex items-center gap-3">
        {profile?.is_active && <NutTrinhChieu />}{" "}
        {user ? (
          <HeaderMenu count={count ?? 0} />
        ) : (
          <Link href="/login" className="nut chinh">
            Đăng nhập
          </Link>
        )}
      </div>
    </header>
  );
}
