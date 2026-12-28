import type { Tree, Frame, Node } from "./chart";
import { motion, type Camera, type Snapshot } from "./motion";
export type { Snapshot } from "./motion";
function camera(t: Tree, f: Frame, focus?: Node, overview = false) {
  const { W, H, left, top, mobile } = f;
  const available = W - left - 24;
  const fit = Math.min(
    available / t.width,
    H / t.height,
    (H - top) / (t.height - t.root.y),
  );
  const minFont = Math.min(...t.nodes.map((n) => n.box.rows[0].font));
  const cap = mobile
    ? Math.min(
        24 / t.root.box.rows[0].font,
        24 / Math.max(...t.nodes.map((n) => n.box.rows[0].font)),
        (0.86 * W) / Math.max(...t.nodes.map((n) => n.box.w)),
      )
    : Infinity;
  // Cây ảnh giữ chữ từ 14px, trừ khi chọn Toàn cảnh.
  const s = treeScale();
  function treeScale() {
    if (t.photos && !overview)
      return Math.max(14 / minFont, Math.min(fit, 1.2));
    return overview ||
      (!mobile && t.nodes.every((n) => n.doi <= 3)) ||
      (!mobile && fit * minFont >= 15)
      ? fit
      : Math.min(
          cap,
          Math.max(fit, 15 / minFont, Math.min(0.85, H / t.height)),
        );
  }
  const center =
    focus ||
    t.nodes.filter((n) => n.doi === 1).sort((a, b) => b.total - a.total)[0];
  const x =
    t.width * s <= available
      ? (W + left - 24 - t.width * s) / 2
      : Math.max(
          W - 24 - t.width * s,
          Math.min(left, (W + left - 24) / 2 - center.x * s),
        );
  const y = Math.max(
    top - t.root.y * s,
    Math.min(mobile ? top : 0, H - t.height * s),
  );
  if (t.photos && !overview && t.width * s > available) {
    // Giữ từ đường ở trên, chọn khoảng ngang thấy được nhiều người nhất, ưu tiên chi đang xem.
    const chi = (n?: Node) => {
      while (n && n.doi > 1) n = n.parent;
      return n?.doi ? n : undefined;
    };
    const now = chi(focus);
    let best = 0,
      cx = x;
    for (const n of t.nodes) {
      if (now && chi(n) !== now) continue;
      const u = clamp(
        (W + left - 24) / 2 - s * n.x,
        W - 24 - s * t.width,
        left,
      );
      let score = 0;
      for (const a of t.nodes)
        if (
          u + s * (a.x - a.w / 2) >= left &&
          u + s * (a.x + a.w / 2) <= W - 24 &&
          y + s * (a.y + a.h) <= H
        )
          score += a.box.rows.length;
      if (score > best) {
        best = score;
        cx = u;
      }
    }
    return { s, x: cx, y, fit };
  }
  return { s, x, y, fit };
}

export type Anchor = { id: string; x: number; y: number; s: number };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function viewport(
  view: HTMLElement,
  art: HTMLElement,
  map: HTMLButtonElement,
  labels: HTMLElement,
  region: HTMLElement,
  tree: Tree,
  f: Frame,
  target: string | null,
  anchor?: Anchor,
  previous?: Snapshot | null,
) {
  const { W, H, left } = f,
    mid = (W + left - 24) / 2;
  const canvas = map.querySelector("canvas")!,
    mini = canvas.getContext("2d")!;
  mini.clearRect(0, 0, 460, 200);
  mini.fillStyle = "#844322";
  for (const n of tree.nodes)
    mini.fillRect(
      ((n.x - n.w / 2) * 460) / tree.width,
      (n.y * 200) / tree.height,
      Math.max(2, (n.w * 460) / tree.width),
      Math.max(3, (n.h * 200) / tree.height),
    );
  const oldNodes = new Map(
    previous?.tree.nodes.map((n) => [n.group?.people[0].id, n]),
  );
  let focus: Node | undefined,
    bestDistance = Infinity;
  const switching = !!previous && previous.tree.photos !== tree.photos;
  if (previous && !switching && !anchor)
    for (const n of tree.nodes) {
      const prior = oldNodes.get(n.group?.people[0].id);
      if (!prior || !n.group) continue;
      const distance =
        (previous.x + previous.s * prior.x - mid) ** 2 +
        (previous.y + previous.s * (prior.y + prior.h / 2) - H / 2) ** 2;
      if (distance < bestDistance) {
        focus = n;
        bestDistance = distance;
      }
    }
  const initial = camera(tree, f, focus, switching || !!anchor);
  const { fit } = initial;
  let { x, y, s } = initial;
  let free = false,
    raf = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const instant = () => reduced.matches || document.hidden;
  let shown: Camera = { x, y, s };
  function bound() {
    if (!free) {
      x =
        tree.width * s <= W - left - 24
          ? mid - (tree.width * s) / 2
          : clamp(x, W - 24 - tree.width * s, left);
      y = clamp(
        y,
        Math.min(H - tree.height * s - 20, 0),
        Math.max(94, H * 0.16),
      );
    } else {
      x = clamp(x, mid - tree.width * s, mid);
      y = clamp(y, H / 2 - tree.height * s, H / 2);
    }
  }
  const indicator = map.lastElementChild as HTMLElement;
  const outline = indicator.firstElementChild as HTMLElement;
  let mapScale = 0;
  let rest = 0;
  function paint({ x, y, s }: Camera, settled = true) {
    shown = { x, y, s };
    // Giữ lớp riêng khi đang động. Đứng yên thì bỏ, để trình duyệt vẽ lại nét mảnh và chữ đúng cỡ.
    art.style.willChange = "transform";
    clearTimeout(rest);
    rest = window.setTimeout(() => {
      art.style.willChange = "";
      art.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    }, 800);
    art.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})`;
    tree.labels.forEach(
      (l, i) =>
        ((labels.children[i] as HTMLElement).style.translate =
          `0 ${y + l.y * s}px`),
    );
    region.hidden =
      !!tree.root.group ||
      (Math.abs(tree.root.x * s + x - mid) < (W - left - 24) / 2 &&
        y + (tree.root.y + tree.root.h) * s > f.top);
    if (!region.hidden) {
      let nearest = tree.root,
        best = Infinity;
      for (const n of tree.nodes) {
        if (!n.group) continue;
        const distance =
          (x + s * n.x - mid) ** 2 + (y + s * (n.y + n.h / 2) - H / 2) ** 2;
        if (distance < best) {
          nearest = n;
          best = distance;
        }
      }
      while (nearest.parent?.group) nearest = nearest.parent;
      const text = "Chi " + nearest.branch + " · " + nearest.box.rows[0].name;
      if (region.textContent !== text) region.textContent = text;
    }
    const hideMap = f.mobile || tree.width * s <= W - left - 24 + 1;
    if (hideMap && document.activeElement === map)
      view.focus({ preventScroll: true });
    map.hidden = hideMap;
    if (!map.hidden) {
      // Chỉ đặt lại kích thước khi dừng để viền không bị co mảnh.
      if (!mapScale || (settled && mapScale !== s)) {
        mapScale = s;
        outline.style.width = (100 * (W - left - 24)) / (s * tree.width) + "%";
        outline.style.height = (100 * H) / (s * tree.height) + "%";
      }
      indicator.style.transform = `translate(${(100 * (left - x)) / (s * tree.width)}%,${(-100 * y) / (s * tree.height)}%)`;
      outline.style.transform = `scale(${mapScale / s})`;
    }
  }
  let ready = false;
  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    ({ x, y, s } = shown);
  }
  function schedule(duration = 320, keepPoint = false) {
    if (!ready) return;
    if (!keepPoint) bound();
    cancelAnimationFrame(raf);
    if (
      instant() ||
      !duration ||
      (shown.s === s && shown.x === x && shown.y === y)
    ) {
      paint({ x, y, s }, instant() || duration !== 0);
      return;
    }
    const from = shown;
    const start = performance.now();
    function tick(now: number) {
      const t = clamp((now - start) / duration, 0, 1);
      const p = 1 - (1 - t) ** 3;
      paint(
        {
          x: from.x + (x - from.x) * p,
          y: from.y + (y - from.y) * p,
          s: from.s + (s - from.s) * p,
        },
        t === 1,
      );
      if (t < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
  }
  function position(n: Node, r: Node["box"]["rows"][number]) {
    return {
      x: r.card ? n.x - n.box.w / 2 + r.left + r.card.width / 2 : n.x,
      y: n.y + r.top + r.height / 2,
    };
  }
  function center(n: Node, index = 0) {
    const r = n.box.rows[index];
    s = Math.max(
      s,
      Math.min(24 / r.font, (W - left - 24) / (r.card?.width ?? n.w)),
    );
    free = true;
    const point = position(n, r);
    x = mid - s * point.x;
    y = H / 2 - s * point.y;
    schedule();
  }
  function home() {
    free = false;
    ({ x, y, s } = camera(tree, f, undefined, true));
    schedule();
  }
  function zoom(
    factor: number,
    a = W / 2,
    b = H / 2,
    dx = 0,
    dy = 0,
    duration = 320,
    wheel = false,
  ) {
    const next = clamp(s * factor, Math.min(0.05, fit), Math.max(4, fit));
    x = a + dx - ((a - x) * next) / s;
    y = b + dy - ((b - y) * next) / s;
    s = next;
    free = true;
    schedule(duration, wheel);
  }
  const points = new Map<number, PointerEvent>();
  let vx = 0,
    vy = 0,
    last = 0;
  let drag = false,
    origin: PointerEvent;
  function gesture() {
    const [a, b = a] = points.values();
    return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)];
  }
  const controller = new AbortController();
  const { signal } = controller;
  view.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const rect = view.getBoundingClientRect();
      const goal = s;
      stop();
      zoom(
        (goal / shown.s) * Math.exp(-e.deltaY * (e.deltaMode ? 0.024 : 0.0015)),
        e.clientX - rect.left,
        e.clientY - rect.top,
        0,
        0,
        160,
        true,
      );
    },
    { passive: false, signal },
  );
  view.addEventListener(
    "pointerdown",
    (e) => {
      stop();
      vx = vy = 0;
      last = e.timeStamp;
      if (e.button || map.contains(e.target as Element)) return;
      drag = points.size > 0;
      origin = e;
      const el = (e.target as Element).closest("button") ?? view;
      el.setPointerCapture(e.pointerId);
      points.set(e.pointerId, e);
    },
    { signal },
  );
  view.addEventListener(
    "pointermove",
    (e) => {
      if (!points.has(e.pointerId)) return;
      if (!drag && Math.hypot(origin.x - e.x, origin.y - e.y) < 5) return;
      drag = true;
      const [a, b, d] = gesture();
      points.set(e.pointerId, e);
      const [u, v, r] = gesture();
      const rect = view.getBoundingClientRect();
      const dt = Math.max(8, e.timeStamp - last);
      last = e.timeStamp;
      vx = 0.4 * vx + (0.6 * (u - a)) / dt;
      vy = 0.4 * vy + (0.6 * (v - b)) / dt;
      zoom(d ? r / d : 1, a - rect.left, b - rect.top, u - a, v - b, 0);
    },
    { signal },
  );
  for (const event of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    view.addEventListener(
      event,
      (e) => {
        if (!points.delete(e.pointerId)) return;
        if (points.size) {
          // Không dùng vận tốc chụm hai ngón làm đà kéo một ngón.
          vx = vy = 0;
          last = e.timeStamp;
          return;
        }
        paint(shown);
        if (
          event !== "pointerup" ||
          !drag ||
          instant() ||
          e.timeStamp - last > 70
        )
          return;
        x += clamp(vx * 90, -180, 180);
        y += clamp(vy * 90, -180, 180);
        schedule(270);
      },
      { signal },
    );
  view.addEventListener(
    "click",
    (e) => {
      if (drag && e.detail && !map.contains(e.target as Element)) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    { capture: true, signal },
  );
  map.addEventListener(
    "click",
    (e) => {
      if (!e.detail) return home();
      free = true;
      const r = canvas.getBoundingClientRect();
      x = mid - ((e.clientX - r.left) / r.width) * tree.width * s;
      y = H / 2 - ((e.clientY - r.top) / r.height) * tree.height * s;
      schedule();
    },
    { signal },
  );
  view.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.startsWith("Arrow")) free = true;
      switch (e.key) {
        case "ArrowLeft":
          x += 80;
          break;
        case "ArrowRight":
          x -= 80;
          break;
        case "ArrowUp":
          y += 80;
          break;
        case "ArrowDown":
          y -= 80;
          break;
        case "+":
        case "=":
          e.preventDefault();
          return zoom(1.25);
        case "-":
          e.preventDefault();
          return zoom(0.8);
        case "Home":
        case "0":
          e.preventDefault();
          return home();
        default:
          return;
      }
      e.preventDefault();
      schedule();
    },
    { signal },
  );
  const selected = tree.nodes.find((n) =>
    n.box.rows.some((r) => r.person?.id === target),
  );
  const pinned =
    anchor && tree.nodes.find((n) => n.group?.people[0].id === anchor.id);
  if (anchor && pinned) {
    s = anchor.s;
    x = anchor.x - s * pinned.x;
    y = anchor.y - s * pinned.y;
    free = true;
  } else if (switching) {
    // Bật tắt ảnh không được làm cây nhảy: đang toàn cảnh thì vẫn toàn cảnh,
    // đang phóng to thì người ở giữa đứng yên, chữ giữ nguyên cỡ.
    const whole = camera(previous.tree, f, undefined, true).fit;
    let nearest = Infinity;
    for (const n of tree.nodes) {
      const prior = oldNodes.get(n.group?.people[0].id);
      if (!prior || previous.s <= whole * 1.03) continue;
      for (const row of prior.box.rows) {
        const from = position(prior, row);
        const px = previous.x + previous.s * from.x;
        const py = previous.y + previous.s * from.y;
        const distance = (px - mid) ** 2 + (py - H / 2) ** 2;
        if (distance >= nearest) continue;
        const next = n.box.rows.find((r) =>
          row.person ? r.person?.id === row.person.id : r.title === row.title,
        );
        if (!next) continue;
        nearest = distance;
        const to = position(n, next);
        s = Math.max(fit, (previous.s * row.font) / next.font);
        x = px - s * to.x;
        y = py - s * to.y;
        free = true;
      }
    }
  } else if (selected)
    center(
      selected,
      selected.box.rows.findIndex((r) => r.person?.id === target),
    );
  bound();
  ready = true;
  const same = previous?.tree === tree;
  const transition = motion(
    art,
    labels,
    tree,
    f,
    { x, y, s },
    !same && !instant() ? previous : null,
  );
  if (previous && same && selected) {
    paint(previous);
    schedule();
  } else paint({ x, y, s });
  function finish() {
    if (!instant()) return;
    transition.dispose(true);
    cancelAnimationFrame(raf);
    paint({ x, y, s });
  }
  reduced.addEventListener("change", finish, { signal });
  document.addEventListener("visibilitychange", finish, { signal });
  return {
    snapshot: () => transition.snapshot(shown),
    zoom,
    home,
    center,
    anchor: (n: Node): Anchor => ({
      id: n.group!.people[0].id,
      x: shown.x + shown.s * n.x,
      y: shown.y + shown.s * n.y,
      s: shown.s,
    }),
    dispose() {
      transition.dispose();
      controller.abort();
      cancelAnimationFrame(raf);
      clearTimeout(rest);
    },
  };
}
