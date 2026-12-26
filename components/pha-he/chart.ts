import type { Person } from "@/types";
import { tinhTrang } from "@/utils/deceased";
import type { Forest, Group } from "./layout";

export type Frame = {
  W: number;
  H: number;
  mobile: boolean;
  left: number;
  top: number;
};
type Measure = (name: string, size: number) => number;
type Member = {
  person?: Person;
  name: string;
  female: boolean;
  title?: string;
};
function member(person: Person): Member {
  return { person, name: person.full_name, female: person.gender === "female" };
}
function ancestors(founders: Person[]): Member[] {
  return ["Ông tổ", "Bà tổ"].map((title, i) => {
    const female = i === 1,
      person = founders.find((p) => (p.gender === "female") === female);
    return { title, person, female, name: person?.full_name || title };
  });
}
/** Cụ đầu chi đã có từ năm đời trở lên thì luôn có sen, dù hồ sơ chưa ghi. Không ghi gì vào dữ liệu. */
export const isElder = (g: Group, heads: Group[]) =>
  g.generations >= 5 && heads.some((h) => h.people[0].id === g.people[0].id);
// Chọn điểm ngắt có dòng dài nhất ngắn nhất. Từ quá dài thì nới thẻ.
function splitName(name: string, font: number, measure: Measure) {
  const words = name.trim().split(/\s+/);
  let lines = [words.join(" ")];
  let text = measure(lines[0], font);
  if (text > 144)
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const width = Math.max(...pair.map((line) => measure(line, font)));
      if (width < text) {
        lines = pair;
        text = width;
      }
    }
  return { lines, text };
}
function layoutBox(
  people: Member[],
  leader: boolean,
  elder: boolean,
  font: number,
  measure: Measure,
  avatar: boolean,
  photos: boolean,
  dim?: Set<string>,
) {
  const k = Math.max(1, font / 30),
    pad = Math.ceil(31 * k);
  const rows = people.map((m, i) => {
    const { person, female } = m,
      size = photos ? 20 : i ? Math.round(font * 0.84) : font;
    const faded = !!person && !!dim?.has(person.id);
    const lost = person && tinhTrang(person) === "mat",
      sen = !faded && !!(lost || m.title || (!photos && elder));
    const red = !faded && (sen || (leader && (!photos || !i)));
    const photo = !sen && avatar && person?.avatar_url;
    const icon = sen
      ? Math.ceil(size * 1.66)
      : photo
        ? Math.ceil(size * 1.15)
        : 0;
    const split = photos ? splitName(m.name, size, measure) : undefined;
    const text = split?.text ?? measure(m.name, size);
    const bg = red
      ? "#8c2019"
      : female
        ? "url(#hong)"
        : person?.gender === "male"
          ? "url(#kim)"
          : "#fffaf0";
    const ink = red
      ? female
        ? "#ffd6e2"
        : "#ffe28c"
      : female
        ? "#87213f"
        : "#5f3208";
    return {
      ...m,
      card: split
        ? {
            lines: split.lines,
            width: Math.max(168, Math.ceil(text) + 24),
            red,
          }
        : undefined,
      sen,
      faded,
      ink: faded ? "#5f3208" : ink,
      bg: faded ? "#fffaf0" : bg,
      icon: photos ? 0 : icon,
      text,
      font: size,
      height: Math.ceil(size * (sen ? 1.5 : 1.3)) + 4,
      top: 0,
      left: 0,
    };
  });
  if (photos) {
    // Mọi thẻ cao bằng nhau, luôn chừa đủ hai dòng tên.
    const h = 204;
    let w = 0;
    for (const r of rows) {
      r.left = w;
      r.height = h;
      w += r.card!.width;
    }
    return { rows, w, h, inset: 0, pad: 0, gold: "", x: 0 };
  }
  const inset = Math.ceil(Math.max(...rows.map((r) => r.icon)) * 0.28);
  let h = 10;
  for (const r of rows) {
    r.top = h;
    r.left = Math.max(pad, Math.ceil(r.icon * 0.72) + 10);
    h += r.height;
  }
  const w = Math.max(
    ...rows.map((r) => Math.ceil(r.text) + r.left + pad + 2 * inset),
  );
  const gold = leader
    ? "#e9bd62"
    : rows.length === 1 && rows[0].female && !rows[0].sen
      ? "url(#vienhong)"
      : "url(#vien)";
  return { rows, w, h: h + 10, inset, pad, gold, x: 0 };
}
export type Box = ReturnType<typeof layoutBox>;
type Column = {
  items: Node[];
  w: number;
  height: number;
  rail: boolean;
  left: number;
  pair: string;
};
type Range = [number, number];
export type Node = {
  group?: Group;
  doi: number;
  total: number;
  parent?: Node;
  box: Box;
  w: number;
  h: number;
  tag: string;
  height: number;
  groups: Column[];
  branch: number;
  outline: Range[];
  offset: number;
  x: number;
  y: number;
  link?: string;
};
export type Parents = Map<string, Set<string>>;
export function chart(
  data: Forest,
  scope: Group | undefined,
  depth: number,
  measure: Measure,
  open: Set<string>,
  frame: Frame,
  avatar: boolean,
  parents: Parents,
  heads = data.roots,
  photos = false,
) {
  const { roots, founders } = data;
  const start = scope ?? (roots.length === 1 ? roots[0] : undefined);
  const ho = !start;
  const max =
    start?.generations ?? Math.max(...roots.map((r) => r.generations));
  const doi = Math.min(max, depth);
  const nodes: Node[] = [],
    levels: number[] = [],
    labels: { d: number; y: number }[] = [];
  const compact = doi >= 3;
  const columnHeight = photos
    ? doi < 4
      ? 750
      : 510
    : ([
        Infinity,
        Infinity,
        Infinity,
        Infinity,
        340,
        frame.H < 800 ? 185 : 255,
        165,
      ][doi] ?? 106);
  function build(p?: Group, parent?: Node, all = false): Node {
    const d = p ? p.depth + 1 : 0,
      expanded = !!p && open.has(p.people[0].id);
    const total = p?.count ?? 0;
    const tag =
      total && (expanded || (!all && d >= doi))
        ? (expanded ? "− " : "") + total + " con cháu"
        : "";
    const font = (compact ? [30, 30, 28] : [36, 40, 30])[d] || 30;
    const box = layoutBox(
      p ? p.people.map(member) : ancestors(founders),
      !p || heads.some((h) => h.people[0].id === p.people[0].id),
      !!p && isElder(p, heads),
      font,
      measure,
      avatar,
      photos,
      data.dim,
    );
    const w = Math.max(tag ? 174 : 0, box.w),
      h = box.h;
    box.x = (w - box.w) / 2;
    const n: Node = {
      group: p,
      doi: d,
      total,
      parent,
      box,
      w,
      h,
      tag,
      height: h + (tag ? 36 : 0),
      groups: [],
      branch: ho && p && d === 1 ? p.branch : 0,
      outline: [],
      offset: 0,
      x: 0,
      y: 0,
    };
    nodes.push(n);
    const limit = photos
      ? d + 1 < doi
        ? 1
        : 3
      : doi === 2
        ? 3
        : doi === 3 && d === 1
          ? 4
          : 6;
    let col: Column | undefined;
    const children = p ? p.children : roots;
    // Chỉ ghép cột khi cùng cặp cha mẹ.
    const pair = (child: Group) =>
      p && p.people.length > 2
        ? p.people
            .flatMap((m, i) =>
              parents.get(child.people[0].id)?.has(m.id) ? [i] : [],
            )
            .join(",")
        : "";
    const ordered =
      p && p.people.length > 2
        ? [...children].sort((a, b) => pair(a).localeCompare(pair(b)))
        : children;
    if (d < doi || all || expanded)
      for (const child of ordered) {
        const c = build(child, n, all || expanded);
        const key = pair(child);
        if (!d || c.groups.length) {
          col = undefined;
          n.groups.push({
            items: [c],
            w: c.w,
            height: 0,
            rail: false,
            left: 0,
            pair: key,
          });
        } else {
          if (
            !col ||
            col.pair !== key ||
            col.items.length === limit ||
            col.height + c.height > columnHeight
          ) {
            col = {
              items: [],
              w: 0,
              height: 0,
              rail: true,
              left: 0,
              pair: key,
            };
            n.groups.push(col);
          }
          col.height += c.height + 14;
          col.items.push(c);
          col.w = Math.max(col.w, c.w + 12);
        }
      }
    // Each outline row includes both the boxes and their connecting rail.
    const outline: Range[] = [];
    for (const g of n.groups) {
      if (g.rail && g.items.length === 1) g.rail = false;
      const rows: Range[] = g.rail ? [[0, g.w]] : g.items[0].outline;
      g.left = outline.length
        ? Math.max(
            ...rows.map(([l], i) =>
              outline[i] ? outline[i][1] + 16 - l : -Infinity,
            ),
          )
        : 0;
      rows.forEach(([l, r], i) => {
        outline[i] = [outline[i]?.[0] ?? l + g.left, r + g.left];
      });
      let y = 0;
      for (const c of g.items) {
        c.offset = y;
        y += c.height + 14;
        levels[d + 1] = Math.max(levels[d + 1] || 0, y - 14);
      }
    }
    const mid = outline.length ? (outline[0][0] + outline[0][1]) / 2 : 0;
    for (const g of n.groups) g.left -= mid;
    const half =
      d !== 1 || doi > 1 || !ho || frame.W < 1500
        ? w / 2
        : Math.max(195, w / 2);
    n.outline = [
      [-half, half],
      ...outline.map(([l, r]): Range => [l - mid, r - mid]),
    ];
    return n;
  }
  const root = build(start);
  const origin = 16 - Math.min(...root.outline.map((r) => r[0]));
  const width = Math.ceil(
    origin + Math.max(...root.outline.map((r) => r[1])) + 8,
  );
  const top: number[] = [];
  const hall = Math.max(
    frame.mobile ? 1100 : compact ? 1250 : 2000,
    root.w / 0.212,
  );
  top[root.doi] = Math.round(
    Math.max(hall * 0.204 - root.h / 2, hall * 0.153 + 14),
  );
  levels[root.doi] = root.height;
  const steps = Math.max(1, levels.length - 2);
  const budget =
    ((frame.H - frame.top - 2) * 25) / 15 -
    levels.reduce((a, b) => a + b, 0) -
    (ho ? 96 : 0) -
    8;
  const gap = Math.max(24, Math.min(64, Math.floor(budget / steps)));
  for (let i = root.doi; i < levels.length; i++) {
    if (i > root.doi)
      top[i] = top[i - 1] + levels[i - 1] + (i === 1 ? 96 : gap);
    if (i) labels.push({ d: i, y: top[i] + 24 });
  }
  const height = Math.ceil(top.at(-1)! + levels.at(-1)! + 8);
  let trunks = "",
    paths = "";
  function place(n: Node, x: number, y: number) {
    n.x = x;
    n.y = y;
    if (!n.groups.length) return;
    const row = top[n.doi + 1],
      bus = row - (n.doi ? gap / 2 : 68);
    const pairs = Array.from(new Set(n.groups.map((g) => g.pair)));
    for (const [i, pair] of pairs.entries()) {
      const columns = n.groups.filter((g) => g.pair === pair);
      const startX = x + ((i + 0.5) / pairs.length - 0.5) * n.box.w * 0.65;
      // Dành lối riêng cho từng cặp, không nhập các thanh ngang khi nhánh lệch tâm.
      const lane =
        bus +
        (i - (pairs.length - 1) / 2) * Math.min(6, gap / (2 * pairs.length));
      const trunk = `M${startX} ${y + n.h - 2}V${lane}`;
      trunks += trunk;
      let left = startX,
        right = startX;
      for (const g of columns) {
        const anchor = x + g.left;
        left = Math.min(left, anchor);
        right = Math.max(right, anchor);
        let last = lane;
        for (const c of g.items) {
          const cy = row + c.offset,
            cx = g.rail ? anchor + 12 + c.w / 2 : anchor;
          const end = g.rail ? cy + c.box.h / 2 : cy + 2;
          const side = g.rail
            ? "H" + (anchor + 12 + c.box.x + c.box.inset + 2)
            : "";
          paths += `M${anchor} ${last}V${end}` + side;
          c.link = trunk + `H${anchor}V${end}` + side;
          place(c, cx, cy);
          last = end;
        }
      }
      paths += `M${left} ${lane}H${right}`;
    }
  }
  place(root, origin, top[root.doi]);
  // Các liên kết bổ sung cũng đi sau khung, cùng màu với đường chính.
  const visible = new Map(nodes.map((n) => [n.group, n]));
  for (const edge of data.extra) {
    const a = visible.get(edge.parent),
      b = visible.get(edge.child);
    if (a && b && a.doi < b.doi)
      paths += `M${a.x} ${a.y + a.h - 2}V${top[b.doi] - gap / 2}H${b.x}V${b.y + 2}`;
  }
  return {
    photos,
    nodes,
    labels,
    paths,
    trunks,
    width,
    height,
    hall,
    max,
    root,
  };
}
export type Tree = ReturnType<typeof chart>;
