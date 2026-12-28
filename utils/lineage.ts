import type { Person, Relationship } from "@/types";

export function getLineageBranch(person: Pick<Person, "note">): number | null {
  const match = person.note?.match(
    /(?:\bChi\s*(?:thứ\s*)?|Người đứng đầu\s*Chi\s*)(?:[:#]\s*)?(\d{1,2})(?!\d)/i,
  );
  return match ? Number(match[1]) : null;
}

export function getLineageHeadBranch(person: Pick<Person, "note">): number | null {
  const match = person.note?.match(/Người đứng đầu Chi\s*(\d{1,2})(?!\d)/i);
  return match ? Number(match[1]) : null;
}

export function isCrossLineageParentChild(parent: Person, child: Person) {
  const parentBranch = getLineageBranch(parent);
  const childBranch = getLineageBranch(child);

  return (
    parentBranch != null &&
    childBranch != null &&
    parentBranch !== childBranch
  );
}

/** Ông tổ, bà tổ chung: cha mẹ của từ hai cụ đứng đầu chi trở lên. Cụ ông đứng trước. */
export function cuTo<P extends Pick<Person, "id" | "gender" | "note">>(
  persons: P[],
  rels: Pick<Relationship, "type" | "person_a" | "person_b">[],
) {
  const heads = new Set(
    persons.filter((p) => getLineageHeadBranch(p) != null).map((p) => p.id),
  );
  const count = new Map<string, number>();
  for (const r of rels)
    if (r.type !== "marriage" && heads.has(r.person_b))
      count.set(r.person_a, (count.get(r.person_a) ?? 0) + 1);
  return persons
    .filter((p) => (count.get(p.id) ?? 0) > 1)
    .sort(
      (a, b) => Number(a.gender === "female") - Number(b.gender === "female"),
    );
}

/** Đã ghi rõ cụ đứng đầu chi thì chỉ lấy các cụ ấy, không kéo theo nhà chưa rõ cha mẹ. */
export function dauChi<P extends Pick<Person, "note">>(roots: P[]) {
  const heads = roots.filter((p) => getLineageHeadBranch(p) != null);
  return heads.length > 1 ? heads : roots;
}
