import type { Frame, Node, Tree } from "./chart";

export type Camera = { x: number; y: number; s: number };
type Rect = { x: number; y: number; w: number; h: number; opacity: number };
type Item = { node: Node; el: HTMLElement; rect: Rect };
type Scene = {
  families: Map<string, Item>;
  hall: Rect;
  lines: HTMLElement;
  opacity: number;
  marks: Map<number, { y: number; el: HTMLElement; opacity: number }>;
};
export type Snapshot = Camera & { tree: Tree; scene: Scene };
const key = (n: Node) => n.group?.people[0].id ?? "founders";
const box = (n: Node): Rect => ({
  x: n.x - n.w / 2,
  y: n.y,
  w: n.w,
  h: n.height,
  opacity: 1,
});
const temple = (t: Tree): Rect => ({
  x: t.root.x - t.hall / 2,
  y: 9,
  w: t.hall,
  h: (t.hall * 9) / 16,
  opacity: 1,
});
const shrink = (r: Rect) => ({
  x: r.x + r.w * 0.4,
  y: r.y + r.h * 0.4,
  w: r.w * 0.2,
  h: r.h * 0.2,
  opacity: 0,
});
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

// Lưu các hình chữ nhật trong hệ tọa độ cây, kể cả khi React vừa gỡ ô cũ.
export function motion(
  art: HTMLElement,
  labels: HTMLElement,
  tree: Tree,
  frame: Frame,
  camera: Camera,
  old?: Snapshot | null,
) {
  const animations = new Map<Animation, (p: number) => void>();
  const copies = new Set<HTMLElement>();

  const lines = art.querySelector<HTMLElement>("[data-lines]")!;
  const scene: Scene = {
    families: new Map(),
    hall: temple(tree),
    lines,
    opacity: 1,
    marks: new Map(),
  };
  const nodes = art.querySelectorAll<HTMLElement>("[data-family]");
  tree.nodes.forEach((node, i) =>
    scene.families.set(key(node), { node, el: nodes[i], rect: box(node) }),
  );
  tree.labels.forEach(({ d, y }, i) =>
    scene.marks.set(d, {
      el: labels.children[i] as HTMLElement,
      y,
      opacity: 1,
    }),
  );

  function ghost(source: HTMLElement, parent: HTMLElement) {
    const el = source.cloneNode(true) as HTMLElement;
    el.inert = true;
    el.setAttribute("aria-hidden", "true");
    el.dataset.ghost = "";
    // Không dùng lại mã dải màu của mây mới.
    const svg = el.querySelector("svg");
    if (svg && svg.querySelector("defs"))
      svg.innerHTML = svg.innerHTML
        .replaceAll('id="', 'id="exit-')
        .replaceAll("url(#", "url(#exit-");
    parent.append(el);
    copies.add(el);
    return el;
  }
  function run(
    el: HTMLElement,
    frames: Keyframe[],
    update: (p: number) => void,
    duration = 610,
    delay = 0,
  ) {
    const a = el.animate(frames, {
      duration,
      delay,
      fill: "both",
      easing: "cubic-bezier(.2,.72,.25,1)",
    });
    animations.set(a, update);
    a.onfinish = () => {
      if (!animations.delete(a)) return;
      update(1);
      if (copies.delete(el)) {
        el.remove();
        for (const [id, item] of scene.families)
          if (item.el === el) scene.families.delete(id);
        for (const [d, item] of scene.marks)
          if (item.el === el) scene.marks.delete(d);
      }
      a.cancel();
    };
  }
  const visible = (r: Rect) =>
    camera.x + camera.s * (r.x + r.w) >= 0 &&
    camera.x + camera.s * r.x <= frame.W &&
    camera.y + camera.s * (r.y + r.h) >= 0 &&
    camera.y + camera.s * r.y <= frame.H + 45;
  function move(
    el: HTMLElement,
    from: Rect,
    to: Rect,
    base: Rect,
    out: Rect,
    delay = 0,
    hall = false,
  ) {
    const style = (r: Rect) => ({
      transform: `translate(${r.x - (hall ? base.x : 0)}px,${r.y - (hall ? base.y : 0)}px) scale(${r.w / base.w},${r.h / base.h})`,
      opacity: r.opacity,
    });
    run(
      el,
      [style(from), style(to)],
      (p) => {
        for (const k of ["x", "y", "w", "h", "opacity"] as const)
          out[k] = mix(from[k], to[k], p);
      },
      580,
      delay + 55,
    );
  }
  if (old) {
    const ratio = old.s / camera.s;
    const convert = (r: Rect) => ({
      x: (old.x - camera.x) / camera.s + r.x * ratio,
      y: (old.y - camera.y) / camera.s + r.y * ratio,
      w: r.w * ratio,
      h: r.h * ratio,
      opacity: r.opacity,
    });
    const before = old.scene;
    const hall = convert(before.hall);
    const end = temple(tree);
    if (visible(hall) || visible(end))
      move(
        art.querySelector("[data-hall]")!,
        hall,
        end,
        end,
        scene.hall,
        0,
        true,
      );

    const current = new Map(scene.families);
    let budget = tree.nodes.length > 180 ? 64 : 120;
    for (const [id, { node, el, rect }] of scene.families) {
      const prior = before.families.get(id);
      let parent = node.parent;
      while (parent && !before.families.has(key(parent)))
        parent = parent.parent;
      const start = prior
        ? convert(prior.rect)
        : shrink(
            convert(
              (parent && before.families.get(key(parent))?.rect) ||
                box(old.tree.root),
            ),
          );
      if (!visible(rect) && !(prior && visible(start))) continue;
      if (budget-- <= 0) continue;
      move(
        el,
        start,
        box(node),
        box(node),
        rect,
        prior ? 0 : Math.min(60, node.doi * 10),
      );
    }
    for (const [id, item] of before.families) {
      if (scene.families.has(id) || item.rect.opacity <= 0) continue;
      const start = convert(item.rect);
      if (!visible(start) || budget-- <= 0) continue;
      let parent = item.node.parent;
      while (parent && !current.has(key(parent))) parent = parent.parent;
      const el = ghost(item.el, art);
      const rect = { ...start };
      scene.families.set(id, { ...item, el, rect });
      move(el, start, shrink(box(parent ?? tree.root)), box(item.node), rect);
    }

    for (const d of new Set([...scene.marks.keys(), ...before.marks.keys()])) {
      const prior = before.marks.get(d);
      const now = scene.marks.get(d);
      const start =
        old.y + old.s * (prior?.y ?? old.tree.labels.at(-1)?.y ?? 0);
      const finish =
        camera.y + camera.s * (now?.y ?? tree.labels.at(-1)?.y ?? 0);
      const mark = now ?? { el: ghost(prior!.el, labels), y: 0, opacity: 0 };
      scene.marks.set(d, mark);
      // Camera đặt translate riêng, nhãn chỉ trượt phần chênh lệch.
      if (!now) mark.el.style.translate = `0 ${finish}px`;
      const style = (y: number, opacity: number): Keyframe => ({
        transform: `translateY(${y - finish}px) translateY(-50%)`,
        opacity,
      });
      run(
        mark.el,
        [style(start, prior?.opacity ?? 0), style(finish, now ? 1 : 0)],
        (p) => {
          mark.y = (mix(start, finish, p) - camera.y) / camera.s;
          mark.opacity = mix(prior?.opacity ?? 0, now ? 1 : 0, p);
        },
        580,
        55,
      );
    }
    if (before.opacity > 0) {
      const copy = ghost(before.lines, art);
      lines.before(copy);
      copy.style.transform = `translate(${(old.x - camera.x) / camera.s}px,${(old.y - camera.y) / camera.s}px) scale(${ratio})`;
      run(copy, [{ opacity: before.opacity }, { opacity: 0 }], () => {}, 65);
    }
    run(
      lines,
      [{ opacity: 0 }, { opacity: 1 }],
      (p) => (scene.opacity = p),
      320,
      300,
    );
  }
  function dispose(finish = false) {
    animations.forEach((update, a) => {
      a.cancel();
      a.onfinish = null;
      if (finish) update(1);
    });
    animations.clear();
    copies.forEach((el) => el.remove());
    copies.clear();
  }
  return {
    dispose,
    snapshot(c: Camera): Snapshot {
      animations.forEach((update, a) =>
        update(a.effect?.getComputedTiming().progress ?? 1),
      );
      for (const [d, mark] of scene.marks) {
        const dest = tree.labels.find((l) => l.d === d)?.y;
        mark.y =
          dest === undefined
            ? (camera.y + mark.y * camera.s - c.y) / c.s
            : dest + ((mark.y - dest) * camera.s) / c.s;
      }
      return { ...c, tree, scene };
    },
  };
}
