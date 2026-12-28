import type { Person, Relationship } from "@/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cuTo } from "@/utils/lineage";

/** Đời và dâu rể suy ra từ quan hệ. Mọi nơi trong web dùng chung cách tính này. */
type Nguoi = Pick<
  Person,
  "id" | "gender" | "generation" | "is_in_law" | "birth_order" | "birth_year"
> & { note?: string | null };
type Noi = Pick<Relationship, "person_a" | "person_b" | "type">;

export function computeGenerations(
  persons: Nguoi[],
  relationships: Noi[],
): Map<string, number> {
  // Build child→parents map (only biological/adopted relationships)
  const childParents = new Map<string, string[]>();
  // Build parent→children map
  const parentChildren = new Map<string, string[]>();

  for (const r of relationships) {
    if (r.type === "biological_child" || r.type === "adopted_child") {
      // person_a = parent, person_b = child
      if (!childParents.has(r.person_b)) childParents.set(r.person_b, []);
      childParents.get(r.person_b)!.push(r.person_a);

      if (!parentChildren.has(r.person_a)) parentChildren.set(r.person_a, []);
      parentChildren.get(r.person_a)!.push(r.person_b);
    }
  }

  // Build marriage map: person → spouses
  const spouseMap = new Map<string, string[]>();
  for (const r of relationships) {
    if (r.type === "marriage") {
      if (!spouseMap.has(r.person_a)) spouseMap.set(r.person_a, []);
      spouseMap.get(r.person_a)!.push(r.person_b);
      if (!spouseMap.has(r.person_b)) spouseMap.set(r.person_b, []);
      spouseMap.get(r.person_b)!.push(r.person_a);
    }
  }

  // Roots = persons who have NO parents AND NO spouses
  // (If they have a spouse, we'll try to get their generation from the spouse later or vice versa)
  const trueRoots = persons.filter(
    (p) => !childParents.has(p.id) && !spouseMap.has(p.id),
  );

  // Also include persons who have spouses, but neither they nor any of their spouses have parents
  // (to jumpstart disconnected families)
  const processedRoots = new Set(trueRoots.map((p) => p.id));
  for (const p of persons.filter(
    (p) => !childParents.has(p.id) && spouseMap.has(p.id),
  )) {
    const spouses = spouseMap.get(p.id) || [];
    const anySpouseHasParents = spouses.some((sId) => childParents.has(sId));
    if (
      !anySpouseHasParents &&
      !processedRoots.has(p.id) &&
      !spouses.some((sId) => processedRoots.has(sId))
    ) {
      // If neither this person nor their spouse has parents, pick one as a root
      trueRoots.push(p);
      processedRoots.add(p.id);
    }
  }

  const genMap = new Map<string, number>();

  // BFS from roots
  const queue: Array<{ id: string; gen: number }> = trueRoots.map((r) => ({
    id: r.id,
    gen: 1,
  }));

  while (queue.length > 0) {
    const { id, gen } = queue.shift()!;

    // Use the longest path (deepest generation)
    // If we've already found a path that makes this person an equal or deeper generation, stop
    if (genMap.has(id) && gen <= genMap.get(id)!) {
      continue;
    }

    if (gen > persons.length) throw new Error("Quan hệ tạo vòng lặp");
    genMap.set(id, gen);

    // Propagate to children
    const children = parentChildren.get(id) || [];
    for (const childId of children) {
      queue.push({ id: childId, gen: gen + 1 });
    }

    // Propagate to spouses to ensure they process their children too,
    // and they get an equal generation.
    const spouses = spouseMap.get(id) || [];
    for (const spouseId of spouses) {
      // We don't want to endlessly loop between spouses, so only push if spouse has a smaller/no generation
      if (!genMap.has(spouseId) || gen > genMap.get(spouseId)!) {
        queue.push({ id: spouseId, gen: gen });
      }
    }
  }

  // Fallback for anyone missed (e.g. disconnected loops)
  // Assign generation to spouses based on their partner's generation
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of persons) {
      if (genMap.has(p.id)) continue;
      const spouses = spouseMap.get(p.id) || [];
      for (const spouseId of spouses) {
        if (genMap.has(spouseId)) {
          genMap.set(p.id, genMap.get(spouseId)!);
          changed = true;
          break;
        }
      }
    }
  }

  // Không ghi đè đời đã lưu nếu cả nhánh không tìm được gốc.
  if (persons.some((p) => !genMap.has(p.id))) {
    throw new Error("Không tìm được người đầu nhánh");
  }
  return genMap;
}

function computeInLaws(
  persons: Nguoi[],
  relationships: Noi[],
): Map<string, boolean> {
  // A person is an in-law if they have a spouse in the tree but no parents in the tree
  const childParents = new Map<string, string[]>();
  const spouseMap = new Map<string, string[]>();

  for (const r of relationships) {
    if (r.type === "biological_child" || r.type === "adopted_child") {
      if (!childParents.has(r.person_b)) childParents.set(r.person_b, []);
      childParents.get(r.person_b)!.push(r.person_a);
    } else if (r.type === "marriage") {
      if (!spouseMap.has(r.person_a)) spouseMap.set(r.person_a, []);
      spouseMap.get(r.person_a)!.push(r.person_b);
      if (!spouseMap.has(r.person_b)) spouseMap.set(r.person_b, []);
      spouseMap.get(r.person_b)!.push(r.person_a);
    }
  }

  const inLawMap = new Map<string, boolean>();

  // Identify "roots" - people with no parents
  for (const p of persons) {
    const hasParents = childParents.has(p.id);
    const hasSpouse = spouseMap.has(p.id);

    // Rule: If they have parents in the tree, they are bloodline (NOT in-law)
    if (hasParents) {
      inLawMap.set(p.id, false);
      continue;
    }

    // Rule: If they have no parents but DO have a spouse
    if (hasSpouse) {
      const spouses = spouseMap.get(p.id) || [];
      const anySpouseHasParents = spouses.some((sId) => childParents.has(sId));

      if (anySpouseHasParents) {
        // Spouse is bloodline -> this person is definitely an in-law
        inLawMap.set(p.id, true);
      } else {
        // Không đổi con rể thành người trong họ chỉ vì người đầu nhánh là nữ.
        inLawMap.set(p.id, p.is_in_law);
      }
    } else {
      // No parents and no spouse -> Root (Generation 1) -> NOT in-law
      inLawMap.set(p.id, false);
    }
  }

  return inLawMap;
}

/** Con thứ: giữ số đã ghi, chỉ xếp tiếp cho người còn trống. */
function computeBirthOrders(persons: Nguoi[], relationships: Noi[]) {
  const people = new Map(persons.map((p) => [p.id, p]));
  const families = new Map<string, Set<string>>();
  for (const { person_a, person_b, type } of relationships) {
    if (type === "marriage" || !people.has(person_b)) continue;
    if (!families.has(person_a)) families.set(person_a, new Set());
    families.get(person_a)!.add(person_b);
  }
  const orders = new Map(persons.map((p) => [p.id, p.birth_order]));
  // Xếp theo cha trước, vì con khác mẹ vẫn chung một thứ tự.
  const parents = [...families.keys()].sort(
    (a, b) =>
      Number(people.get(b)?.gender === "male") -
      Number(people.get(a)?.gender === "male"),
  );
  for (const parent of parents) {
    const children = [...families.get(parent)!];
    let next = Math.max(0, ...children.map((id) => orders.get(id) ?? 0));
    children
      .filter((id) => orders.get(id) == null)
      .sort(
        (a, b) =>
          (people.get(a)!.birth_year ?? 9999) -
          (people.get(b)!.birth_year ?? 9999),
      )
      .forEach((id) => orders.set(id, ++next));
  }
  return orders;
}

/** Báo lỗi nếu quan hệ tạo vòng lặp. */
export function tinhThuBac(persons: Nguoi[], relationships: Noi[]) {
  // Đời tính từ cụ đứng đầu chi, như trên cây. Ông tổ, bà tổ chung đứng riêng.
  const founders = new Set(
    cuTo(persons.map((p) => ({ ...p, note: p.note ?? null })), relationships).map((p) => p.id),
  );
  computeGenerations(persons, relationships); // Báo vòng lặp trên toàn bộ quan hệ.
  const below = relationships.filter(
    (r) => !founders.has(r.person_a) && !founders.has(r.person_b),
  );
  const generations = computeGenerations(persons, below);
  const inLaws = computeInLaws(persons, relationships);
  const orders = computeBirthOrders(persons, below);
  return new Map(
    persons.map((p) => [
      p.id,
      {
        generation: founders.has(p.id) ? p.generation : generations.get(p.id)!,
        is_in_law: inLaws.get(p.id)!,
        birth_order: orders.get(p.id) ?? null,
      },
    ]),
  );
}

/** Người có đời hoặc vai đổi vì các quan hệ mới. Chỗ lệch sẵn từ trước để trang Kiểm tra báo, không lẳng lặng sửa. */
export function anhHuong(persons: Nguoi[], relationships: Noi[], moi: Noi[]) {
  const before = tinhThuBac(persons, relationships);
  const after = tinhThuBac(persons, [...relationships, ...moi]);
  const ends = new Set(moi.flatMap((r) => [r.person_a, r.person_b]));
  return persons.flatMap((p) => {
    const { generation, is_in_law } = after.get(p.id)!;
    const old = before.get(p.id)!;
    const stale = generation !== p.generation || is_in_law !== p.is_in_law;
    const caused =
      ends.has(p.id) ||
      generation !== old.generation ||
      is_in_law !== old.is_in_law;
    return stale && caused
      ? [{ id: p.id, generation, is_in_law, dauMoi: ends.has(p.id) }]
      : [];
  });
}

export async function docBang<T>(db: SupabaseClient, table: string, columns: string) {
  const rows: T[] = [];
  const limit = 500;
  for (;;) {
    const { data, error, count } = await db
      .from(table)
      .select(columns, { count: "exact" })
      .order("id")
      .range(rows.length, rows.length + limit - 1);
    if (error) throw error;
    rows.push(...(data as T[]));
    if (count == null ? data.length < limit : rows.length >= count) return rows;
    if (!data.length) throw new Error("Chưa tải đủ gia phả.");
  }
}

export async function luuThuBac(
  db: SupabaseClient,
  rows: ({ id: string } & Partial<
    Pick<Person, "generation" | "is_in_law" | "birth_order">
  >)[],
) {
  for (let i = 0; i < rows.length; i += 20) {
    const results = await Promise.all(
      rows
        .slice(i, i + 20)
        .map(({ id, ...values }) =>
          db.from("persons").update(values).eq("id", id).select("id").single(),
        ),
    );
    // Supabase trả lỗi chứ không ném, phải tự xem từng kết quả.
    const failed = results.find((r) => r.error);
    if (failed) throw failed.error;
  }
}

/** Nối hai người đã có hồ sơ rồi tự sửa đời, dâu rể. Ném lỗi nếu chưa nối được. */
export async function noiQuanHe(
  db: SupabaseClient,
  link: Noi & { note?: string | null },
  xacNhan: (soNguoi: number) => Promise<boolean>,
): Promise<"xong" | "huy" | "vong-lap" | "chua-tinh-doi"> {
  const [persons, relationships] = await Promise.all([
    docBang<Nguoi>(
      db,
      "persons",
      "id,gender,generation,is_in_law,birth_order,birth_year,note",
    ),
    docBang<Noi>(db, "relationships", "id,person_a,person_b,type"),
  ]);
  if (link.person_a === link.person_b) return "vong-lap";
  if (relationships.some((r) =>
    (r.type === "marriage") === (link.type === "marriage") &&
    ((r.person_a === link.person_a && r.person_b === link.person_b) ||
      (r.type === "marriage" && r.person_a === link.person_b && r.person_b === link.person_a))
  )) throw new Error("Hai người đã có quan hệ này.");
  let changes: ReturnType<typeof anhHuong>;
  try {
    changes = anhHuong(persons, relationships, [link]);
  } catch {
    // Thêm cạnh không thể gỡ vòng lặp có sẵn.
    return "vong-lap";
  }
  const others = changes.filter((c) => !c.dauMoi).length;
  if (others && !(await xacNhan(others))) return "huy";
  const { error } = await db.from("relationships").insert(link);
  if (error) throw error;
  try {
    await luuThuBac(
      db,
      changes.map(({ id, generation, is_in_law }) => ({
        id,
        generation,
        is_in_law,
      })),
    );
  } catch {
    return "chua-tinh-doi";
  }
  return "xong";
}

/** Tên lót Thị là nữ. Không chắc thì trả về undefined. */
export function gioiTheoTen(name: string) {
  return /\sthị\s/i.test(name.normalize("NFC")) ? ("female" as const) : undefined;
}

export function conThuTiep(children: Pick<Person, "birth_order">[]) {
  return Math.max(children.length, ...children.map((p) => p.birth_order ?? 0)) + 1;
}

export type CanXem = { id: string; ten: string; ly: string; sua?: boolean };
/** Những chỗ đáng ngờ. Chỉ nêu ra cho người xem lại, không tự sửa. */
export function canXem(persons: Person[], relationships: Relationship[]) {
  const people = new Map(persons.map((p) => [p.id, p]));
  const linked = new Set<string>();
  const parents = new Map<string, Person[]>();
  const children = new Map<string, Person[]>();
  const found: CanXem[] = [];
  const add = (p: Person, ly: string, sua = false) =>
    found.push({ id: p.id, ten: p.full_name, ly, sua });

  for (const { person_a, person_b, type } of relationships) {
    const a = people.get(person_a),
      b = people.get(person_b);
    if (!a || !b) continue;
    linked.add(a.id).add(b.id);
    if (type === "marriage") {
      if (a.gender === b.gender && a.gender !== "other")
        add(a, `Cùng giới tính với vợ hoặc chồng là ${b.full_name}.`, true);
      continue;
    }
    children.set(a.id, [...(children.get(a.id) ?? []), b]);
    if (type === "biological_child")
      parents.set(b.id, [...(parents.get(b.id) ?? []), a]);
    if (a.birth_year && b.birth_year && b.birth_year - a.birth_year < 12)
      add(b, `Năm sinh không hợp với cha mẹ là ${a.full_name}.`, true);
  }
  for (const p of persons) {
    if (gioiTheoTen(p.full_name) && p.gender === "male")
      add(p, "Tên lót Thị nhưng đang ghi là nam.", true);
    if (p.birth_year && p.death_year && p.death_year < p.birth_year)
      add(p, "Năm mất trước năm sinh.", true);
    if (!linked.has(p.id) && persons.length > 1) add(p, "Chưa nối với ai trong họ.");
    if ((parents.get(p.id) ?? []).filter((q) => q.gender === "male").length > 1)
      add(p, "Đang ghi hai người cha.");
  }
  for (const [id, kids] of children) {
    const father = people.get(id)!;
    // Xét theo cha để không báo hai lần cho cùng một nhà.
    if (father.gender !== "male") continue;
    const households = new Map<string, number>();
    for (const kid of kids) {
      const mothers = (parents.get(kid.id) ?? []).filter(
        (q) => q.gender === "female",
      );
      if (mothers.length < 2) continue;
      const names = mothers
        .map((q) => q.full_name)
        .sort()
        .join(" và ");
      households.set(names, (households.get(names) ?? 0) + 1);
    }
    for (const [names, count] of households)
      add(father, `${count} người con đang ghi cả ${names} là mẹ.`);
    const names = new Map<string, number>();
    for (const kid of kids)
      names.set(kid.full_name, (names.get(kid.full_name) ?? 0) + 1);
    for (const [name, count] of names)
      if (count > 1)
        add(father, `Có ${count} người con cùng tên ${name}, có thể nhập trùng.`);
  }
  return found;
}
