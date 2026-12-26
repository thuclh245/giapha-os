import { chart, type Box } from "../../pha-he/chart";
import type { Forest, Group } from "../../pha-he/layout";

export type Shot = { root: Group; parent: Group; children: Group[] };

// Toàn cảnh đã có hai đời đầu. Bắt đầu ở đời hai để luôn thấy cả ông bà.
export function tourPlan(roots: Group[]) {
  return roots.map((root) => {
    const frames: Shot[] = [];
    let level =
      root.children.some((c) => c.children.length) && root.children.length <= 6
        ? root.children
        : [root];
    while (level.length) {
      for (const parent of level) {
        const n = parent.children.length;
        const pages = Math.max(Number(parent === root), Math.ceil(n / 4));
        for (let i = 0; i < pages; i++) {
          frames.push({
            root,
            parent,
            children: parent.children.slice(
              Math.floor((i * n) / pages),
              Math.floor(((i + 1) * n) / pages),
            ),
          });
        }
      }
      level = level.flatMap((g) => g.children);
    }
    return frames;
  });
}

export function tourShot(plan: Shot[][], slide: number) {
  const round = Math.floor(slide / 7);
  const step = slide % 7;
  if (!step || !plan.length) return;
  const branch = plan[round % plan.length];
  return branch[
    (Math.floor(round / plan.length) * 6 + step - 1) % branch.length
  ];
}

const hall = 1344;
const frame = { W: 1920, H: 1080, left: 0, top: 0, mobile: false };

// Chỉ lấy khung gốc của chart để giữ màu, sen và thứ tự như cây tra cứu.
// TV dùng cùng cỡ chữ cho cả hai người và khoảng cách riêng cho bốn cột.
function panel(
  data: Forest,
  group: Group | undefined,
  w: number,
  compact: boolean,
) {
  const source = chart(
    group ? data : { ...data, roots: [] },
    group,
    0,
    () => 0,
    new Set(),
    frame,
    false,
    new Map(),
  ).root.box;
  const font = compact ? 23 : 24;
  const height = compact ? 33 : 44;
  const margin = compact ? 7 : 10;
  const rows = source.rows.map((r, i) => ({
    ...r,
    font,
    height,
    top: margin + i * height,
    icon: r.sen ? height : 0,
    left: r.sen ? height + 2 : 26,
  }));
  const box: Box = {
    ...source,
    rows,
    w,
    h: 2 * margin + height * rows.length,
    pad: 26,
    inset: rows.some((r) => r.sen) ? Math.ceil(height * 0.28) : 0,
  };
  return { box, x: 0, y: 0, group };
}

type Panel = ReturnType<typeof panel>;
export type Scene = {
  overview: boolean;
  nodes: Panel[];
  paths: string[];
  bottom: number;
  hall: number;
  levels: number[];
};

export function compose(data: Forest, shot?: Shot): Scene {
  const nodes: Panel[] = [],
    paths: string[] = [],
    levels: number[] = [];
  let bottom = 0;
  if (!shot) {
    const ancestors = panel(data, undefined, 284, true);
    ancestors.y = 206;
    nodes.push(ancestors);
    bottom = 338;
    for (let start = 0; start < data.roots.length; start += 4) {
      const row = data.roots.slice(start, start + 4);
      const top = bottom;
      const bus = top - 40;
      paths.push(`M0 ${ancestors.y + ancestors.box.h}V${bus}`);
      row.forEach((root, i) => {
        const head = panel(data, root, 310, true);
        head.x = (i - (row.length - 1) / 2) * 334;
        head.y = top;
        nodes.push(head);
        paths.push(`M0 ${bus}H${head.x}v8M${head.x} ${top - 6}v6`);
        const end = top + head.box.h;
        let y = end + 16;
        const spine = head.x - 154;
        for (const child of root.children.slice(0, 6)) {
          const c = panel(data, child, 290, true);
          c.x = head.x + 12;
          c.y = y;
          nodes.push(c);
          paths.push(
            `M${head.x} ${end}v8H${spine}V${y + c.box.h / 2}H${c.x - c.box.w / 2 + c.box.inset}`,
          );
          y += c.box.h + 8;
        }
        bottom = Math.max(bottom, y + (start + 4 < data.roots.length ? 48 : 0));
      });
    }
  } else {
    const { parent, children } = shot;
    const rows = [
      ...(parent.parent ? [[parent.parent]] : []),
      [parent],
      ...(children.length ? [children] : []),
    ].map((row) => {
      const width = row.length === 4 ? 260 : row.length === 3 ? 330 : 360;
      return row.map((g, i) => ({
        ...panel(data, g, width, false),
        x: (i - (row.length - 1) / 2) * (width + 20),
      }));
    });
    const heights = rows.map((row) => Math.max(...row.map((n) => n.box.h)));
    const gap = Math.max(
      44,
      (600 - heights.reduce((a, b) => a + b, 0)) / Math.max(1, rows.length - 1),
    );
    rows.forEach((row, i) => {
      const y = i ? bottom + gap : 0;
      levels.push(y + row[0].box.h / 2);
      for (const n of row) {
        n.y = y;
        nodes.push(n);
        if (i) paths.push(`M0 ${bottom}V${y - 22}H${n.x}V${y}`);
      }
      bottom = y + heights[i];
    });
  }
  return { overview: !shot, nodes, paths, levels, bottom, hall };
}
export function tvCamera(tree: Scene, w: number, h: number) {
  const { overview, nodes, bottom, hall } = tree;
  const width = Math.max(...nodes.map((g) => 2 * Math.abs(g.x) + g.box.w));
  const k = overview
    ? Math.min((w * 0.87) / hall, (h * 0.92) / bottom)
    : Math.min((w * 0.87) / width, (h * 0.84) / bottom);
  return {
    x: w * 0.525,
    y: overview ? Math.max(0, h * 0.92 - bottom * k) / 2 : (h - bottom * k) / 2,
    k,
    font: Math.min(40 / k, nodes[0].box.rows[0].font),
  };
}
