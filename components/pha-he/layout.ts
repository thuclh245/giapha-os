import { getLineageHeadBranch, getLineageBranch } from "@/utils/lineage";
import type { Person, Relationship } from "@/types";

export const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d")
    .trim();
export const matches = (p: Person, q: string) =>
  plain(p.full_name + " " + (p.other_names ?? "")).includes(plain(q));
// Chỉ suy khi một phía có căn cứ thuộc họ. Hai người cùng thiếu cha mẹ thì giữ nguyên.
export function classifyFamily(people: Person[], rels: Relationship[]) {
  const children = new Set(
    rels.filter((r) => r.type !== "marriage").map((r) => r.person_b),
  );
  const kin = new Set(
    people
      .filter(
        (p) =>
          !p.is_in_law &&
          (children.has(p.id) || getLineageHeadBranch(p) != null),
      )
      .map((p) => p.id),
  );
  const spouses = new Set<string>();
  for (const { type, person_a: a, person_b: b } of rels) {
    if (type !== "marriage") continue;
    if (kin.has(a) && !kin.has(b)) spouses.add(b);
    if (kin.has(b) && !kin.has(a)) spouses.add(a);
  }
  return people.map((p) =>
    !p.is_in_law && spouses.has(p.id) ? { ...p, is_in_law: true } : p,
  );
}
export function familyRole(p: Person) {
  return !p.is_in_law
    ? "Trong họ"
    : p.gender === "female"
      ? "Vợ"
      : p.gender === "male"
        ? "Chồng"
        : "Bạn đời";
}
export function yearLine(p: Person) {
  const death = p.death_year ?? p.death_lunar_year;
  return death
    ? p.birth_year
      ? p.birth_year + " – " + death
      : "Mất " + death
    : p.birth_year
      ? "Sinh " + p.birth_year
      : "";
}
export type Group = {
  people: Person[];
  children: Group[];
  parent?: Group;
  depth: number;
  generations: number;
  count: number;
  branch: number;
};
/** Ông tổ, bà tổ chung: cha mẹ của từ hai cụ đứng đầu chi trở lên. Cụ ông đứng trước. */
export function cuTo(persons: Person[], rels: Relationship[]) {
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
export function forest(
  allPersons: Person[],
  allRels: Relationship[],
  rootId: string | null,
) {
  // Hai cụ đứng riêng trong từ đường, các chi vẫn tính từ cụ đứng đầu chi.
  const founders = cuTo(allPersons, allRels);
  const apart = new Set(
    founders.some((p) => p.id === rootId) ? [] : founders.map((p) => p.id),
  );
  const persons = allPersons.filter((p) => !apart.has(p.id));
  const rels = allRels.filter(
    (r) => !apart.has(r.person_a) && !apart.has(r.person_b),
  );
  const linked = new Set<string>(),
    child = new Set<string>(),
    mates = new Map<string, string[]>();
  for (const { person_a: a, person_b: b, type } of rels) {
    linked.add(a);
    linked.add(b);
    if (type === "marriage") {
      mates.set(a, [...(mates.get(a) ?? []), b]);
      mates.set(b, [...(mates.get(b) ?? []), a]);
    } else child.add(b);
  }
  const byId = new Map(persons.map((p) => [p.id, p]));
  const groups: Group[] = [],
    owner = new Map<string, Group>();
  // Keep each marriage cluster together even when a spouse has remarried.
  for (const p of persons) {
    if (
      owner.has(p.id) ||
      (!linked.has(p.id) && rootId !== p.id && getLineageHeadBranch(p) == null)
    )
      continue;
    const g: Group = {
      people: [p],
      children: [],
      depth: 0,
      generations: 1,
      count: 0,
      branch: 0,
    };
    groups.push(g);
    owner.set(p.id, g);
    for (const m of g.people)
      for (const id of mates.get(m.id) ?? []) {
        if (!owner.has(id)) {
          g.people.push(byId.get(id)!);
          owner.set(id, g);
        }
      }
    const rank = (m: Person) =>
      getLineageHeadBranch(m) != null
        ? -3
        : m.is_in_law
          ? 2
          : child.has(m.id)
            ? -1
            : 0;
    g.people.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (mates.get(b.id)?.length ?? 0) - (mates.get(a.id)?.length ?? 0),
    );
  }
  // Mỗi gia đình chiếm một vị trí, kể cả khi có nhiều liên kết cha mẹ.
  const extra: { parent: Group; child: Group }[] = [];
  const selected = rootId ? owner.get(rootId) : undefined;
  // Prefer a recorded lineage parent when several households share a child.
  function priority(r: Relationship) {
    const a = owner.get(r.person_a)!,
      b = owner.get(r.person_b)!;
    const person = byId.get(r.person_a)!;
    return (
      Number(b.people[0].id !== r.person_b) * 4 +
      Number(person.is_in_law) * 2 +
      Number(a.people[0] !== person)
    );
  }
  for (const r of rels
    .filter((r) => r.type !== "marriage")
    .sort((a, b) => priority(a) - priority(b))) {
    const a = owner.get(r.person_a)!,
      b = owner.get(r.person_b)!;
    if (b === selected || a === b) continue;

    if (b.parent) {
      if (b.parent !== a && !extra.some((e) => e.parent === a && e.child === b))
        extra.push({ parent: a, child: b });
      continue;
    }
    let ancestor: Group | undefined = a;
    while (ancestor && ancestor !== b) ancestor = ancestor.parent;
    if (ancestor) continue;
    b.parent = a;
    a.children.push(b);
  }
  const roots = selected ? [selected] : groups.filter((g) => !g.parent);
  const used = new Set<number>();
  const numberOf = (g: Group) =>
    getLineageHeadBranch(g.people[0]) ?? getLineageBranch(g.people[0]);
  for (const g of roots) {
    const n = numberOf(g);
    if (n && !used.has(n)) {
      g.branch = n;
      used.add(n);
    }
  }
  let next = 1;
  function measure(g: Group, branch: number, depth: number) {
    g.branch = branch;
    g.depth = depth;
    g.children.sort(
      (a, b) =>
        (a.people[0].birth_order ?? Infinity) -
          (b.people[0].birth_order ?? Infinity) ||
        (a.people[0].birth_year ?? Infinity) -
          (b.people[0].birth_year ?? Infinity),
    );
    g.count = g.children.reduce(
      (sum, c) => sum + c.people.length + measure(c, branch, depth + 1),
      0,
    );
    g.generations = 1 + Math.max(0, ...g.children.map((c) => c.generations));
    return g.count;
  }
  for (const g of roots) {
    while (used.has(next)) next++;
    measure(g, g.branch || next++, 0);
  }
  roots.sort((a, b) => a.branch - b.branch);
  const names = new Map<string, number>();
  for (const g of roots) {
    const name = g.people[0].full_name.trim().split(/\s+/)[0];
    if (name) names.set(name, (names.get(name) ?? 0) + 1);
  }
  let surname = [...names].sort((a, b) => b[1] - a[1])[0]?.[0];
  // Các trưởng chi cùng họ và cùng chữ đệm thì đó là tên dòng họ, ví dụ "Lê Huy".
  const heads = roots
    .map((g) => g.people[0].full_name.trim().split(/\s+/))
    .filter((w) => w[0] === surname);
  if (
    heads.length > 1 &&
    heads.every((w) => w.length > 2 && w[1] === heads[0][1])
  )
    surname += " " + heads[0][1];
  return {
    roots,
    rootId,
    founders,
    owner,
    extra,
    surname,
    unlinked: persons.length - owner.size,
  };
}
export type Forest = ReturnType<typeof forest> & { dim?: Set<string> };

// MemberList needs every household in parent-first order to infer generations.
export function layout(
  persons: Person[],
  rels: Relationship[],
  rootId: string | null,
) {
  const { roots, founders, owner } = forest(persons, rels, rootId);
  const nodes: Group[] = [];
  const apart = founders.filter((p) => !owner.has(p.id));
  if (apart.length)
    nodes.push({
      people: apart,
      children: [],
      depth: 0,
      generations: 1,
      count: 0,
      branch: 0,
    });
  function visit(g: Group) {
    nodes.push(g);
    g.children.forEach(visit);
  }
  roots.forEach(visit);
  return { nodes };
}
