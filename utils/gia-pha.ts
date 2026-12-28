import { cache } from "react";
import { getProfile, getSupabase } from "./supabase/queries";
import { forDisplay } from "./deceased";
import { choNguoiXem } from "./nguoi-xem";
import type { Person, Relationship } from "@/types";

type Tree = { persons: Person[]; relationships: Relationship[] };
export const giaPha = cache(async (editing = false) => {
  const [db, profile] = await Promise.all([getSupabase(), getProfile()]);
  if (!profile?.is_active) {
    const { data, error } = await db.rpc("gia_pha_cong_khai");
    if (error) throw error;
    const tree: Tree = data;
    const persons = tree.persons.map(
      ({
        id,
        full_name,
        gender,
        birth_order,
        generation,
        is_in_law,
        is_deceased,
        note,
      }) => ({
        id,
        full_name,
        gender,
        birth_order,
        generation,
        is_in_law,
        is_deceased,
        note,
        birth_day: null,
        birth_month: null,
        birth_year: null,
        death_day: null,
        death_month: null,
        death_year: null,
        death_lunar_day: null,
        death_lunar_month: null,
        death_lunar_year: null,
        avatar_url: null,
        other_names: null,
        created_at: null,
        updated_at: null,
      }),
    );
    const relationships = tree.relationships.map(
      ({ id, type, person_a, person_b }) => ({
        id,
        type,
        person_a,
        person_b,
        created_at: null,
        updated_at: null,
      }),
    );
    return { persons, relationships, canEdit: false, active: false };
  }
  const all = <T>(table: "persons" | "relationships") =>
    docHet<T>((from, to) =>
      db
        .from(table)
        .select("*", { count: "exact" })
        .order(table === "persons" ? "birth_year" : "created_at", {
          nullsFirst: false,
        })
        .order("id")
        .range(from, to),
    );
  const [persons, relationships] = await Promise.all([
    all<Person>("persons"),
    all<Relationship>("relationships"),
  ]);
  const canEdit = editing && ["admin", "editor"].includes(profile.role);
  return {
    ...choNguoiXem(persons.map(forDisplay), relationships, canEdit),
    canEdit,
    active: true,
  };
});
export const viecHo = cache(async () => {
  if (!(await getProfile())?.is_active) return [];
  const db = await getSupabase();
  return docHet((from, to) =>
    db
      .from("custom_events")
      .select("id,name,content,event_date,location,created_by", { count: "exact" })
      .order("event_date")
      .order("id")
      .range(from, to),
  );
});

// PostgREST có thể trả ít hơn số dòng yêu cầu. Mỗi truy vấn cần thứ tự ổn định.
export async function docHet<T>(
  page: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: unknown;
    count: number | null;
  }>,
) {
  const rows: T[] = [];
  const limit = 500;
  for (;;) {
    const { data, error, count } = await page(rows.length, rows.length + limit - 1);
    if (error) throw error;
    if (!data || (!data.length && rows.length < (count ?? 0)))
      throw new Error("Không tải đủ dữ liệu.");
    rows.push(...data);
    if (count == null ? data.length < limit : rows.length >= count) return rows;
  }
}
