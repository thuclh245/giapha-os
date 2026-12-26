import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(path, base = import.meta.url) {
  const url = new URL(
    path.replace("@/", "../../../") + ".ts",
    path.startsWith("@/") ? import.meta.url : base,
  );
  const { outputText } = ts.transpileModule(readFileSync(url, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, (id) =>
    load(id, url),
  );
  return exports;
}
const { normalizeFamilyRelationships } = load("@/utils/treeHelpers");
const { persons, relationships } = JSON.parse(
  readFileSync(
    new URL("../../../data/giapha-converted.json", import.meta.url),
    "utf8",
  ),
);
const rels = normalizeFamilyRelationships(
  relationships,
  new Map(persons.map((p) => [p.id, p])),
);
const { forest } = load("../../pha-he/layout");
const { tourPlan, tourShot, compose, tvCamera } = load("./layout");
function check(people, links) {
  const data = forest(people, links, null);
  const plan = tourPlan(data.roots);
  const visited = new Set(),
    seen = new Set();
  let min = Infinity;
  for (
    let slide = 0;
    slide <=
    7 * plan.length * Math.ceil(Math.max(...plan.map((b) => b.length)) / 6);
    slide++
  ) {
    const shot = tourShot(plan, slide);
    if (visited.has(shot)) continue;
    visited.add(shot);
    const tree = compose(data, shot);
    // Đường nối chỉ dùng các đoạn ngang, dọc và lệnh di chuyển bút.
    for (const path of tree.paths) {
      let x = 0,
        y = 0;
      for (const [, cmd, a, b] of path.matchAll(
        /([MHVv])(-?[\d.]+)(?: (-?[\d.]+))?/g,
      )) {
        const nextX = cmd === "M" || cmd === "H" ? Number(a) : x;
        const nextY =
          cmd === "M"
            ? Number(b)
            : cmd === "V"
              ? Number(a)
              : cmd === "v"
                ? y + Number(a)
                : y;
        if (cmd !== "M")
          for (const n of tree.nodes) {
            const { box } = n;
            for (const r of box.rows) {
              assert(
                Math.max(x, nextX) <= n.x - box.w / 2 + box.inset + r.left ||
                  Math.min(x, nextX) >= n.x + box.w / 2 - box.inset - box.pad ||
                  Math.max(y, nextY) <= n.y + r.top ||
                  Math.min(y, nextY) >= n.y + r.top + r.height,
                "Đường đè tên trang " + slide,
              );
            }
          }
        x = nextX;
        y = nextY;
      }
    }
    for (const [w, h] of [
      [1920, 1080],
      [1366, 768],
      [768, 1024],
      [390, 844],
      [360, 800],
    ]) {
      const view = tvCamera(tree, w, h);
      const bounds = [];
      for (const { box, x, y } of tree.nodes) {
        const left = view.x + (x - box.w / 2) * view.k,
          right = left + box.w * view.k,
          top = view.y + y * view.k,
          bottom = top + box.h * view.k;
        assert(
          left >= 0 && right <= w && top >= 0 && bottom <= h,
          "Ra ngoài trang " + slide,
        );
        for (const b of bounds)
          assert(
            left >= b.right ||
              right <= b.left ||
              top >= b.bottom ||
              bottom <= b.top,
            "Chồng ô trang " + slide,
          );
        bounds.push({ left, right, top, bottom });
        for (const r of box.rows) {
          if (r.person) seen.add(r.person.id);
          assert(
            r.top + r.height <= box.h &&
              r.left + box.pad + 2 * box.inset < box.w,
          );
          if (w === 1920) min = Math.min(min, view.font * view.k);
        }
      }
    }
  }
  console.log(
    visited.size,
    "trang,",
    seen.size,
    "người, chữ nhỏ nhất",
    min.toFixed(2),
    "px",
  );
  assert.equal(visited.size, plan.flat().length + 1);
  assert(min > 24);
  assert(people.every((p) => seen.has(p.id)));
}
check(persons, rels);
const small = Array.from({ length: 6 }, (_, i) => ({
  id: String(i),
  full_name: "Người " + i,
  gender: i % 2 ? "female" : "male",
  note: i === 2 || i === 4 ? "Người đứng đầu Chi " + i : "",
}));
check(
  small,
  [
    [0, 2],
    [0, 4],
    [1, 2],
    [1, 4],
    [2, 3],
    [4, 5],
  ].map(([a, b]) => ({
    person_a: String(a),
    person_b: String(b),
    type: a < 2 ? "biological_child" : "marriage",
  })),
);
