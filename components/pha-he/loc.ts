import type { Person } from "@/types";
import { getLineageHeadBranch } from "@/utils/lineage";
import type { Forest, Group } from "./layout";

export const ten = {
  trai: "Con trai",
  gai: "Con gái",
  dau: "Con dâu",
  re: "Con rể",
};
export type Loai = keyof typeof ten;

export function loai(p: Person): Loai | undefined {
  if (p.gender === "male") return p.is_in_law ? "re" : "trai";
  if (p.gender === "female") return p.is_in_law ? "dau" : "gai";
}

export function loc(
  data: Forest,
  hien: ReadonlySet<Loai>,
  depth: number,
  open: ReadonlySet<string>,
): Forest {
  if (!hien.size || hien.size === 4) return data;
  const dim = new Set<string>();
  const owner = new Map<string, Group>();
  const copies = new Map<Group, Group>();
  const fixed = new Set(data.founders.map((p) => p.id));
  for (const g of data.roots) fixed.add(g.people[0].id);
  if (data.rootId) fixed.add(data.rootId);

  function matches(p: Person) {
    const type = loai(p);
    return (
      !type ||
      hien.has(type) ||
      fixed.has(p.id) ||
      getLineageHeadBranch(p) != null
    );
  }
  function visit(g: Group, parent?: Group, all = false): Group | undefined {
    const head = g.people[0];
    const copy: Group = { ...g, parent, children: [], count: 0 };
    // Dưới nhãn thu gọn, tính như khi mở hết nhánh.
    const expanded = all || open.has(head.id);
    const boundary = !expanded && g.depth + 1 >= depth;
    const visible = g.people.filter(matches);
    if (boundary && !visible.length) return;
    for (const child of g.children) {
      const c = visit(child, copy, expanded || boundary);
      if (c) {
        copy.children.push(c);
        copy.count += c.people.length + c.count;
      }
    }
    if (!visible.length && !copy.count) return;
    copy.people = g.people.filter(
      (p) => p === head || !p.is_in_law || visible.includes(p),
    );
    for (const p of copy.people) {
      owner.set(p.id, copy);
      if (!visible.includes(p)) dim.add(p.id);
    }
    copies.set(g, copy);
    return copy;
  }
  const roots = data.roots.map((g) => visit(g)!);
  const extra = data.extra.flatMap((edge) => {
    const parent = copies.get(edge.parent),
      child = copies.get(edge.child);
    return parent && child ? [{ parent, child }] : [];
  });
  return { ...data, roots, owner, extra, dim };
}
