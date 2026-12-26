import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { seed } from "../../scripts/xem-thu/du-lieu.mjs";

// Nạp trực tiếp mã ứng dụng trên Node 20, không ghi bản biên dịch.
function load(path) {
  const src = readFileSync(new URL(path + ".ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, (id) =>
    load(id.replace("@/", "../../")),
  );
  return exports;
}
const { normalizeFamilyRelationships } = load("../../utils/treeHelpers");
const { forest, classifyFamily } = load("./layout");
const { chart, isElder } = load("./chart");
const { loc } = load("./loc");
const { cloud } = load("./cloud");
const { tinhTrang } = load("../../utils/deceased");
// Có thể truyền do.json của bản duyệt để dùng số đo Playfair.
const em = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], "utf8"))
  : {};
const measure = (name, size) =>
  Array.from(name).reduce(
    (sum, c) => sum + (em[c] ?? (/[il .]/.test(c) ? 0.3 : 0.62)) * size,
    0,
  );
let runs = 0;
for (const mode of ["mau", "ho"]) {
  process.env.XEM_THU = mode;
  const { persons, relationships } = seed();
  const rels = normalizeFamilyRelationships(
    relationships,
    new Map(persons.map((p) => [p.id, p])),
  );
  const people = classifyFamily(persons, rels);
  const data = forest(people, rels, null);
  console.log(
    "Hồ sơ đã mất",
    people.filter((p) => tinhTrang(p) === "mat").length,
  );
  const parents = new Map();
  for (const r of rels)
    if (r.type !== "marriage") {
      if (!parents.has(r.person_b)) parents.set(r.person_b, new Set());
      parents.get(r.person_b).add(r.person_a);
    }
  const max = Math.max(...data.roots.map((g) => g.generations));
  console.log(
    mode,
    persons.length,
    data.owner.size,
    data.unlinked,
    max,
    data.roots.length,
  );
  if (mode === "ho") {
    assert.equal(persons.length, 616);
    assert.equal(max, 7);
  }
  for (const scope of [undefined, ...data.roots])
    for (let d = 1; d <= (scope?.generations ?? max); d++)
      for (const photos of [false, true])
        for (const [W, H] of [
          [1920, 900],
          [1366, 620],
          [390, 600],
        ]) {
          const frame = {
            W,
            H,
            top: 10,
            mobile: W < 680,
            left: W < 680 ? 46 : 64,
          };
          const draw = (open) =>
            chart(
              data,
              scope,
              d,
              measure,
              open,
              frame,
              true,
              parents,
              data.roots,
              photos,
            );
          const tree = draw(new Set());
          const expected = people
            .filter((p) => {
              const g = data.owner.get(p.id);
              return g
                ? (!scope || scope.branch === g.branch) && g.depth < d
                : !scope && data.founders.includes(p);
            })
            .map((p) => p.id);
          const ids = [],
            rects = [],
            svgIds = new Set();
          for (const [i, n] of tree.nodes.entries()) {
            const b = n.box;
            if (!photos) {
              const svg = cloud(b, "test" + i);
              assert(!/NaN|Infinity/.test(svg));
              for (const [, id] of svg.matchAll(/id="([^"]+)"/g)) {
                assert(!svgIds.has(id));
                svgIds.add(id);
              }
              for (const [, id] of svg.matchAll(/url\(#([^)]+)\)/g))
                assert(svgIds.has(id));
            }
            const l = n.x - n.w / 2,
              r = l + n.w,
              t = n.y - (n.branch ? 45 : 0),
              bottom = n.y + n.height;
            assert(l >= 0 && r <= tree.width && bottom <= tree.height);
            for (const a of rects)
              assert(
                r + 14 <= a.l ||
                  l >= a.r + 14 ||
                  bottom + 12 <= a.t ||
                  t >= a.bottom + 12,
              );
            rects.push({ l, r, t, bottom });
            if (photos) {
              let x = 0;
              for (const [j, row] of b.rows.entries()) {
                if (row.person) ids.push(row.person.id);
                const { lines, width, red } = row.card;
                assert.equal(
                  red,
                  !!row.title ||
                    tinhTrang(row.person) === "mat" ||
                    (!j && data.roots.includes(n.group)),
                );
                if (row.person && tinhTrang(row.person) === "song")
                  assert(!red);
                assert.equal(
                  lines.join(" "),
                  row.name.trim().replace(/\s+/g, " "),
                );
                assert(lines.length <= 2 && b.h === 204 && width === 168);
                assert(
                  lines.every((line) => measure(line, row.font) <= width - 24),
                );
                assert.equal(row.left, x);
                x += width;
              }
              assert.equal(x, b.w);
              continue;
            }
            let y = 10;
            for (const row of b.rows) {
              if (row.person) ids.push(row.person.id);
              assert.equal(
                row.sen,
                !!row.title ||
                  tinhTrang(row.person) === "mat" ||
                  (!!n.group && isElder(n.group, data.roots)),
              );
              assert(
                row.left >= 29 && b.w - 2 * b.inset - row.left - row.text >= 29,
              );
              assert(row.height >= 1.3 * row.font && row.top === y);
              if (row.icon)
                assert(
                  row.left >= row.icon * 0.72 + 8 && b.inset >= row.icon * 0.28,
                );
              y += row.height;
            }
            assert.equal(y + 10, b.h);
          }
          assert.deepEqual(ids.sort(), expected.sort());
          assert.deepEqual(
            tree.labels.map((l) => l.d),
            Array.from({ length: d }, (_, i) => i + 1),
          );
          const chosen = tree.nodes.find((n) => n.tag);
          if (chosen) {
            const expanded = draw(new Set([chosen.group.people[0].id]));
            assert.equal(
              expanded.nodes.reduce((sum, n) => sum + n.box.rows.length, 0),
              tree.nodes.reduce((sum, n) => sum + n.box.rows.length, 0) +
                chosen.total,
            );
          }
          runs++;
        }
  const original = structuredClone(data);
  assert.equal(loc(data, new Set(), 1, new Set()), data);
  const frame = { W: 1366, H: 620, top: 10, mobile: false, left: 64 };
  for (const types of [["trai"], ["gai"], ["dau"], ["trai", "gai"]]) {
    const selected = new Set(types);
    const wanted = (p) => {
      if (
        data.founders.includes(p) ||
        data.roots.some((g) => g.people[0] === p)
      )
        return true;
      if (p.gender === "male") return selected.has(p.is_in_law ? "re" : "trai");
      if (p.gender === "female")
        return selected.has(p.is_in_law ? "dau" : "gai");
      return true;
    };
    for (const scope of [undefined, ...data.roots])
      for (let d = 1; d <= (scope?.generations ?? max); d++) {
        function draw(open, photos) {
          const filtered = loc(data, selected, d, open);
          const root = filtered.roots.find((g) => g.branch === scope?.branch);
          for (const g of new Set(filtered.owner.values())) {
            assert.equal(
              g.generations,
              data.owner.get(g.people[0].id).generations,
            );
            for (const c of g.children) assert.equal(c.parent, g);
          }
          for (const { parent, child } of filtered.extra)
            for (const g of [parent, child])
              assert.equal(filtered.owner.get(g.people[0].id), g);
          return chart(
            filtered,
            root,
            d,
            measure,
            open,
            frame,
            true,
            parents,
            data.roots,
            photos,
          ).nodes;
        }
        for (const photos of [false, true]) {
          const nodes = draw(new Set(), photos);
          const ids = new Set(),
            rects = [];
          const boundary = nodes.filter((n) => n.doi === d);
          const opened = draw(
            new Set(boundary.map((n) => n.group.people[0].id)),
            photos,
          );
          const counts = new Map();
          for (const n of opened)
            for (let a = n.parent; a?.group; a = a.parent) {
              const id = a.group.people[0].id;
              counts.set(id, (counts.get(id) ?? 0) + n.box.rows.length);
            }
          for (const n of nodes) {
            const l = n.x - n.w / 2,
              r = l + n.w,
              t = n.y - (n.branch ? 45 : 0),
              b = n.y + n.height;
            for (const a of rects)
              assert(r <= a.l || l >= a.r || b <= a.t || t >= a.b);
            rects.push({ l, r, t, b });
            if (n.group && n.doi === d) {
              const count = counts.get(n.group.people[0].id) ?? 0;
              assert.equal(n.tag, count ? count + " con cháu" : "");
            } else assert(!n.tag);
            for (const row of n.box.rows) {
              const p = row.person;
              if (!p) continue;
              ids.add(p.id);
              assert.equal(row.faded, !wanted(p));
              if (row.faded) {
                assert(!p.is_in_law && !row.sen && !row.card?.red);
                assert.equal(row.bg, "#fffaf0");
                assert.equal(row.ink, "#5f3208");
                assert(n.groups.length || n.group.people.some(wanted));
              }
            }
          }
          for (const p of people) {
            const g = data.owner.get(p.id);
            if (
              wanted(p) &&
              (g
                ? g.depth < d && (!scope || scope.branch === g.branch)
                : !scope && data.founders.includes(p))
            )
              assert(ids.has(p.id));
          }
          runs++;
        }
      }
  }
  assert.deepEqual(data, original);
}
console.log(runs, "bố cục đạt");

// Hai người vợ, mỗi cặp có con riêng, một người đứng ngoài cây.
const people = ["a", "b", "c", "d", "e", "f"].map((id, i) => ({
  id,
  full_name: id,
  gender: i === 1 || i === 2 ? "female" : i === 3 ? "other" : "male",
  avatar_url: "/avatar.webp",
  is_deceased: i === 2,
  note: i === 0 ? "Người đứng đầu Chi 1" : null,
}));
const rels = ["ab", "ac", "ad", "bd", "ae", "ce"].map(
  ([person_a, person_b], i) => ({
    person_a,
    person_b,
    type: i < 2 ? "marriage" : i === 5 ? "adopted_child" : "biological_child",
  }),
);
const parents = new Map([
  ["d", new Set(["a", "b"])],
  ["e", new Set(["a", "c"])],
]);
const frame = { W: 1366, H: 640, top: 10, mobile: false, left: 64 };
const whole = forest(people, rels, null);
const draw = (id) =>
  chart(
    forest(people, rels, id),
    undefined,
    2,
    measure,
    new Set(),
    frame,
    true,
    parents,
    whole.roots,
  );
const t = draw(null);
assert.equal(whole.unlinked, 1);
assert.equal(t.root.groups.length, 2);
assert.notEqual(t.root.groups[0].pair, t.root.groups[1].pair);
assert.deepEqual(
  t.root.box.rows.map((r) => r.sen),
  [false, false, true],
);
assert.equal(t.root.box.rows[0].bg, "#8c2019");
assert.equal(t.nodes[1].box.rows[0].bg, "#fffaf0");
assert.equal(draw("f").root.box.rows[0].bg, "url(#kim)");
assert.equal(draw("d").nodes.length, 1);
assert.equal(forest([], [], null).roots.length, 0);

const cards = chart(
  whole,
  undefined,
  2,
  measure,
  new Set(),
  frame,
  true,
  parents,
  whole.roots,
  true,
);
assert.deepEqual(
  cards.root.box.rows.map((r) => r.card.red),
  [true, false, true],
);

// Chọn người dâu làm gốc vẫn giữ đúng người đó.
const family = classifyFamily(people, rels);
const fromWife = forest(family, rels, "b");
const filtered = loc(fromWife, new Set(["trai"]), 2, new Set());
assert(filtered.owner.has("b") && !filtered.dim.has("b"));
assert(!filtered.owner.has("c"));
assert(filtered.owner.has("d") && !filtered.dim.has("d"));
