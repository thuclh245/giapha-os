import { getSupabase, getProfile } from "@/utils/supabase/queries";
import { redirect } from "next/navigation";
import GalleryClient from "@/components/GalleryClient";
import type { GalleryItem } from "@/types";

export const metadata = {
  title: "Ảnh gia đình | Gia Phả OS",
  description: "Lưu giữ và chia sẻ hình ảnh, kỷ niệm dòng họ",
};

export default async function GalleryPage() {
  const supabase = await getSupabase();
  const profile = await getProfile();
  if (!profile?.is_active) redirect("/dashboard");

  const items: GalleryItem[] = [];
  for (;;) {
    const { data, count, error } = await supabase
      .from("gallery_items")
      .select("*", { count: "exact" })
      .order("event_date", { ascending: false, nullsFirst: false })
      .order("id")
      .range(items.length, items.length + 499);
    if (error) throw error;
    items.push(...data);
    if (!data.length || items.length >= (count ?? Infinity)) break;
  }
  return (
    <main className="flex-1 min-w-0 w-full">
      <GalleryClient initialItems={items} isAdmin={profile.role === "admin"} />
    </main>
  );
}
