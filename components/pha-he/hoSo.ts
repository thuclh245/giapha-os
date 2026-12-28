import type { Person, Relationship } from "@/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { choNguoiXem } from "@/utils/nguoi-xem";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { getLineageBranch } from "@/utils/lineage";
import { docBang } from "@/utils/thu-bac";
import { tinhTrang } from "@/utils/deceased";
import { homNayVN } from "@/utils/lich-viet/viec-ho";
import { classifyFamily, forest } from "./layout";
import { age, lunar, solarDeath } from "./dates";

export type Source = {
  persons?: Person[];
  relationships?: Relationship[];
  fetchFullPerson?: boolean;
  reload?: boolean;
};
export async function loadProfile(
  id: string,
  source: Source,
  db: SupabaseClient,
  admin: boolean,
  edit: boolean,
  signal: AbortSignal,
  publicOnly = false,
) {
  // Lịch họ đã bỏ ghi chú dùng để nhận diện các chi.
  if (publicOnly)
    source = {
      persons: source.persons ?? [],
      relationships: source.relationships ?? [],
    };
  const known = source.fetchFullPerson ? undefined : source.persons;
  // Supabase chỉ trả 1.000 dòng mỗi lần, quan hệ trong họ đã nhiều hơn.
  const tatCa = async <T,>(table: string) => ({
    data: await docBang<T>(db, table, "*"),
    error: null,
  });
  const [people, links, details, one, own] = await Promise.all([
    known
      ? { data: known, error: null }
      : tatCa<Person>("persons"),
    source.relationships
      ? { data: source.relationships, error: null }
      : tatCa<Relationship>("relationships"),
    admin && !publicOnly
      ? db
          .from("person_details_private")
          .select("*")
          .eq("person_id", id)
          .abortSignal(signal)
          .maybeSingle()
      : null,
    !publicOnly && known && (source.reload || !known.some((q) => q.id === id))
      ? db.from("persons").select("*").eq("id", id).abortSignal(signal).single()
      : null,
    // Vừa thêm xong thì quan hệ trong trang chưa kịp có người này.
    !publicOnly && source.relationships && source.reload
      ? db
          .from("relationships")
          .select("*")
          .or(`person_a.eq.${id},person_b.eq.${id}`)
          .abortSignal(signal)
      : null,
  ]);
  if (
    people.error ||
    links.error ||
    details?.error ||
    one?.error ||
    own?.error
  )
    throw Error("Không tải được hồ sơ");
  const list: Person[] = one?.data
    ? [...people.data.filter((q: Person) => q.id !== id), one.data]
    : people.data;
  const visible = choNguoiXem(
    list,
    own?.data
      ? [
          ...(links.data as Relationship[]).filter(
            (r) => r.person_a !== id && r.person_b !== id,
          ),
          ...own.data,
        ]
      : (links.data as Relationship[]),
    edit,
  );
  const map = new Map(visible.persons.map((q) => [q.id, q]));
  const rels = normalizeFamilyRelationships(visible.relationships, map);
  const family = classifyFamily(visible.persons, rels);
  const p = family.find((q) => q.id === id);
  if (!p) throw Error("Không tìm thấy hồ sơ");
  const tree = forest(family, rels, null),
    group = tree.owner.get(id);
  const branch = getLineageBranch(p) ?? group?.branch;
  const today = homNayVN(),
    status = tinhTrang(p, today.getFullYear());
  const mat = status === "mat";
  const parents: Person[] = [],
    partners: Person[] = [],
    children: Person[] = [];
  for (const r of rels) {
    const a = r.person_a === id;
    if (!a && r.person_b !== id) continue;
    const other = map.get(a ? r.person_b : r.person_a)!;
    const target = r.type === "marriage" ? partners : a ? children : parents;
    if (!target.includes(other)) target.push(other);
  }
  children.sort(
    (a, b) =>
      (a.birth_order ?? Infinity) - (b.birth_order ?? Infinity) ||
      (a.birth_year ?? Infinity) - (b.birth_year ?? Infinity),
  );
  const meta = [
    p.generation && "Đời " + p.generation,
    branch && "Chi " + branch,
    p.is_in_law
      ? p.gender === "female"
        ? "Dâu"
        : p.gender === "male"
          ? "Rể"
          : ""
      : p.birth_order &&
        (p.birth_order === 1 ? "Con trưởng" : "Con thứ " + p.birth_order),
  ]
    .filter(Boolean)
    .join(" · ");
  const years = status === "chua-ro" ? null : age(p, today);
  const life = years != null && years >= 0 ? years + " tuổi" : "";
  const birth = date(p.birth_year, p.birth_month, p.birth_day);
  const rows: [string, string][] = [
    ["Tên khác", p.other_names ?? ""],
    ["Ngày sinh", [birth, !mat && life].filter(Boolean).join(" · ")],
  ];
  const extra: Partial<Person> | undefined = details?.data;
  // Đời 2, đời 3 chưa rõ còn hay mất: chừa sẵn dòng trống để gia đình điền, không coi là đã mất.
  const elder =
    !mat &&
    status === "chua-ro" &&
    (p.generation ?? (group ? group.depth + 1 : Infinity)) <= 3;
  if (elder) rows.push(["Ngày mất", ""], ["Ngày giỗ", ""]);
  if (mat) {
    const am = lunar(p.death_year, p.death_month, p.death_day);
    const memorial =
      p.death_lunar_day && p.death_lunar_month
        ? { day: p.death_lunar_day, month: p.death_lunar_month, leap: false }
        : am;
    rows.push(
      [
        "Ngày mất",
        date(p.death_year, p.death_month, p.death_day) || solarDeath(p) || "",
      ],
      [
        "Ngày giỗ",
        memorial
          ? memorial.day +
            " tháng " +
            memorial.month +
            (memorial.leap ? " nhuận" : "") +
            " âm lịch"
          : "",
      ],
      [years != null && years < 60 ? "Hưởng dương" : "Hưởng thọ", life],
    );
  } else if (admin) {
    const contact: [string, string][] = [
      ["Nghề nghiệp", extra?.occupation ?? ""],
      ["Nơi ở", extra?.current_residence ?? ""],
      ["Số điện thoại", extra?.phone_number ?? ""],
    ];
    rows.push(...contact.filter(([, value]) => !elder || value));
  }
  // Bỏ các câu máy tự ghi khi nhập bảng tính; phần gia đình tự viết thì giữ. Chuyện con nuôi chỉ nằm ở trang hồ sơ đầy đủ. Dữ liệu gốc không đổi.
  const note = String(extra?.note ?? p.note ?? "")
    .replace(/(Chi thứ|Ngày thu thập):\s*[\d/]+\.?/g, "")
    .replace(/(Vợ|Chồng) của Lê [^.\d]*\.?/g, "")
    .replace(/[\s(,;.–-]*con\s+nuôi[\s),;:.–-]*/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^\s*Chi \d+\.?\s*$/, "") // Số chi đã nằm dưới tên.
    .trim();
  if (!publicOnly && note) rows.push(["Ghi chú", note]);
  const href =
    "/dashboard/members?view=hall&" +
    (parents.length + partners.length + children.length ? "id=" : "rootId=") +
    encodeURIComponent(id);
  return {
    p,
    mat,
    meta,
    rows,
    parents,
    partners,
    children,
    href,
    initial: { ...map.get(id)!, ...extra, id },
  };
}
function date(y: number | null, m: number | null, d: number | null) {
  return (
    [d || "", m ? "tháng " + m : ""].filter(Boolean).join(" ") +
    (y ? (m || d ? ", " : "Năm ") + y : "")
  );
}
export type Profile = Awaited<ReturnType<typeof loadProfile>>;
