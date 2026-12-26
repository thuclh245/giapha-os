"use client";

import { Person, Relationship } from "@/types";
import { createClient } from "@/utils/supabase/client";
import TrangViec from "./chung/TrangViec";
import { useState } from "react";

interface LineageManagerProps {
  persons: Person[];
  relationships: Relationship[];
}

interface ComputedUpdate {
  id: string;
  full_name: string;
  old_generation: number | null;
  new_generation: number | null;
  old_birth_order: number | null;
  new_birth_order: number | null;
  old_is_in_law: boolean;
  new_is_in_law: boolean;
  gender: string;
  changed: boolean;
}

// ─── Algorithm helpers ────────────────────────────────────────────────────────

function computeGenerations(
  persons: Person[],
  relationships: Relationship[],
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

  // Persons not reachable from any root (orphaned or disconnected in-laws)
  // leave generation as null -- we don't assign them
  return genMap;
}

function computeInLaws(
  persons: Person[],
  relationships: Relationship[],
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
      // Ambiguity check: If NEITHER spouse has parents, one is root, one is in-law.
      // Usually, we keep the one already marked as NOT in-law as the root,
      // or we use gender as a fallback (male = bloodline in many traditional Vietnamese genealogies).
      const spouses = spouseMap.get(p.id) || [];
      const anySpouseHasParents = spouses.some((sId) => childParents.has(sId));

      if (anySpouseHasParents) {
        // Spouse is bloodline -> this person is definitely an in-law
        inLawMap.set(p.id, true);
      } else {
        // Neither has parents. Identify the "core" ancestor.
        // If one is already marked as not in-law in DB, keep it.
        // Otherwise, prioritize male.
        const spousesData = spouses.map((sId) =>
          persons.find((per) => per.id === sId),
        );
        const shouldBeBloodline =
          !p.is_in_law ||
          (p.gender === "male" &&
            spousesData.every((s) => s?.gender !== "male"));

        inLawMap.set(p.id, !shouldBeBloodline);
      }
    } else {
      // No parents and no spouse -> Root (Generation 1) -> NOT in-law
      inLawMap.set(p.id, false);
    }
  }

  return inLawMap;
}

function computeBirthOrders(
  persons: Person[],
  relationships: Relationship[],
): Map<string, number> {
  // For each parent→children group, keep relationship order as a fallback.
  // Priority: existing birth_order -> birth_year -> relationship/import order -> name.
  const parentChildren = new Map<string, string[]>();

  for (const r of relationships) {
    if (r.type === "biological_child" || r.type === "adopted_child") {
      if (!parentChildren.has(r.person_a)) parentChildren.set(r.person_a, []);
      const children = parentChildren.get(r.person_a)!;
      if (!children.includes(r.person_b)) {
        children.push(r.person_b);
      }
    }
  }

  const personsById = new Map(persons.map((p) => [p.id, p]));
  const orderMap = new Map<string, number>();

  for (const [, childIds] of parentChildren) {
    const sourceOrder = new Map(childIds.map((id, index) => [id, index]));
    const sorted = [...childIds].sort((a, b) => {
      const pa = personsById.get(a);
      const pb = personsById.get(b);

      const aOrder = pa?.birth_order ?? null;
      const bOrder = pb?.birth_order ?? null;
      if (aOrder != null && bOrder != null && aOrder !== bOrder) {
        return aOrder - bOrder;
      }

      const aYear = pa?.birth_year ?? Infinity;
      const bYear = pb?.birth_year ?? Infinity;
      if (aYear !== bYear) return aYear - bYear;

      const aSourceOrder = sourceOrder.get(a) ?? Infinity;
      const bSourceOrder = sourceOrder.get(b) ?? Infinity;
      if (aSourceOrder !== bSourceOrder) return aSourceOrder - bSourceOrder;

      return (pa?.full_name ?? "").localeCompare(pb?.full_name ?? "", "vi");
    });

    // Only assign order to non-in-law children
    let order = 1;
    for (const childId of sorted) {
      const p = personsById.get(childId);
      if (p && !p.is_in_law) {
        // Keep the largest order if already assigned from another parent
        // (e.g., father has 3 kids, mother has 1 kid. the mother's 1st kid might be father's 3rd. assign 3rd)
        if (!orderMap.has(childId) || orderMap.get(childId)! < order) {
          orderMap.set(childId, order);
        }
        order++;
      }
    }
  }

  return orderMap;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function LineageManager({
  persons,
  relationships,
}: LineageManagerProps) {
  const supabase = createClient();

  const [updates, setUpdates] = useState<ComputedUpdate[] | null>(null);
  const [computing, setComputing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const handleCompute = () => {
    setComputing(true);
    setApplied(false);
    setError(null);

    try {
      const genMap = computeGenerations(persons, relationships);
      const orderMap = computeBirthOrders(persons, relationships);
      const inLawMap = computeInLaws(persons, relationships);

      const result: ComputedUpdate[] = persons.map((p) => {
        const newGen = genMap.has(p.id) ? genMap.get(p.id)! : null;
        const newOrder = orderMap.has(p.id) ? orderMap.get(p.id)! : null;
        const newInLaw = inLawMap.get(p.id) ?? false;

        return {
          id: p.id,
          full_name: p.full_name,
          old_generation: p.generation,
          new_generation: newGen,
          old_birth_order: p.birth_order,
          new_birth_order: newOrder,
          old_is_in_law: p.is_in_law,
          new_is_in_law: newInLaw,
          gender: p.gender,
          changed:
            newGen !== p.generation ||
            newOrder !== p.birth_order ||
            newInLaw !== p.is_in_law,
        };
      });

      // Sort: changed first, then by new generation, then by new birth_order
      result.sort((a, b) => {
        if (a.changed !== b.changed) return a.changed ? -1 : 1;
        const gA = a.new_generation ?? 999;
        const gB = b.new_generation ?? 999;
        if (gA !== gB) return gA - gB;
        const oA = a.new_birth_order ?? 999;
        const oB = b.new_birth_order ?? 999;
        return oA - oB;
      });

      setUpdates(result);
    } catch {
      setError("Lỗi tính toán.");
    } finally {
      setComputing(false);
    }
  };

  const handleApply = async () => {
    if (!updates) return;
    setApplying(true);
    setError(null);

    try {
      const changedOnly = updates.filter((u) => u.changed);
      // Batch update in chunks of 20
      const CHUNK = 20;
      for (let i = 0; i < changedOnly.length; i += CHUNK) {
        const chunk = changedOnly.slice(i, i + CHUNK);
        // Update each person individually (Supabase doesn't support bulk upsert with different values easily)
        const results = await Promise.all(
          chunk.map((u) =>
            supabase
              .from("persons")
              .update({
                generation: u.new_generation,
                birth_order: u.new_birth_order,
                is_in_law: u.new_is_in_law,
              })
              .eq("id", u.id)
              .select("id")
              .single(),
          ),
        );
        // Supabase trả lỗi chứ không ném, phải tự xem từng kết quả.
        const failed = results.find((r) => r.error);
        if (failed) throw failed.error;
      }
      setApplied(true);
    } catch {
      setError(
        "Chưa cập nhật đủ, một phần có thể đã lưu. Tải lại trang rồi tính thử lại.",
      );
    } finally {
      setApplying(false);
    }
  };

  const changedCount = updates?.filter((u) => u.changed).length ?? 0;
  const displayedRows = showAll
    ? (updates ?? [])
    : (updates ?? []).slice(0, 20);

  const canApply = updates && changedCount > 0 && !applied;

  return (
    <TrangViec
      ten="Thứ bậc trong họ"
      nut={
        <>
          <button
            className={canApply ? "nut" : "nut chinh"}
            disabled={computing || applying}
            onClick={handleCompute}
          >
            {computing ? "Đang tính…" : "Tính thử"}
          </button>
          {canApply && (
            <button
              className="nut chinh"
              disabled={applying}
              onClick={handleApply}
            >
              {applying
                ? "Đang cập nhật…"
                : `Áp dụng (${changedCount} thay đổi)`}
            </button>
          )}
        </>
      }
    >
      <details className="the-lua py-2 mb-6">
        <summary className="cursor-pointer py-3 font-semibold text-(--son)">
          Cách tính
        </summary>
        <div className="space-y-3 pb-4">
          <p>
            <b>Đời.</b> Từ người đầu nhánh là đời 1, mỗi thế hệ con cháu tăng
            một đời. Vợ chồng cùng đời.
          </p>
          <p>
            <b>Thứ tự sinh.</b> Anh chị em được xếp theo thứ tự đã ghi, rồi theo
            năm sinh và thứ tự trong sổ. Không xếp dâu rể.
          </p>
          <p>
            <b>Dâu rể.</b> Người chưa ghi cha mẹ, có vợ hoặc chồng đã ghi cha mẹ
            trong họ, được tính là dâu hoặc rể.
          </p>
        </div>
      </details>
      {error && (
        <p role="alert" className="loi">
          {error}
        </p>
      )}
      {applied && (
        <p role="status">
          Đã cập nhật {changedCount} hồ sơ. Tải lại trang để xem kết quả.
        </p>
      )}
      {updates && (
        <>
          <h2 className="tieu-muc">
            {applied ? "Kết quả" : "Xem trước"} · {changedCount}/
            {updates.length} hồ sơ thay đổi
          </h2>
          <table className="bang-lua max-lg:block lg:rounded-3xl lg:overflow-hidden lg:border-separate lg:border-spacing-0 lg:bg-(--lua-the)">
            <thead className="max-lg:sr-only">
              <tr>
                <th>Họ tên</th>
                <th>Đời</th>
                <th>Thứ tự sinh</th>
                <th>Dâu rể</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody className="max-lg:grid max-lg:grid-cols-1 max-lg:gap-4">
              {displayedRows.map((u) => {
                const role = u.gender === "male" ? "Rể" : "Dâu";
                return (
                  <tr
                    key={u.id}
                    className="the-lua lg:border-0 lg:bg-transparent lg:p-0 max-lg:block max-lg:min-w-0 max-lg:[&>td]:flex max-lg:[&>td]:justify-between max-lg:[&>td]:gap-2 max-lg:[&>td]:px-0 max-lg:[&>td]:py-2"
                  >
                    <td className="font-semibold max-lg:border-t-0 lg:max-w-xs">
                      {u.full_name}
                    </td>
                    <ThayDoi
                      ten="Đời"
                      cu={u.old_generation}
                      moi={u.new_generation}
                    />
                    <ThayDoi
                      ten="Thứ tự sinh"
                      cu={u.old_birth_order}
                      moi={u.new_birth_order}
                    />
                    <ThayDoi
                      ten="Dâu rể"
                      cu={u.old_is_in_law ? role : null}
                      moi={
                        u.new_is_in_law
                          ? role
                          : u.old_is_in_law
                            ? "Người trong họ"
                            : null
                      }
                    />
                    <td>
                      <span className="lg:hidden" aria-hidden>
                        Trạng thái
                      </span>
                      {u.changed
                        ? applied
                          ? "Đã cập nhật"
                          : "Thay đổi"
                        : "Không đổi"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {updates.length > 20 && (
            <button className="nut mt-4" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Thu gọn" : `Xem tất cả ${updates.length} người`}
            </button>
          )}
        </>
      )}
    </TrangViec>
  );
}
function ThayDoi({
  ten,
  cu,
  moi,
}: {
  ten: string;
  cu: string | number | null;
  moi: string | number | null;
}) {
  return (
    <td>
      <span className="lg:hidden" aria-hidden>
        {ten}
      </span>
      <span>
        {cu ?? "—"}
        {cu !== moi && (
          <strong className="text-(--son)"> → {moi ?? "—"}</strong>
        )}
      </span>
    </td>
  );
}
