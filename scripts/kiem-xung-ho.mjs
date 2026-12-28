import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import { LunarYear, ShouXingUtil as sky } from "lunar-javascript";
import ts from "typescript";

function load(file) {
  const source = readFileSync(new URL("../utils/" + file, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  compileFunction(code, ["exports"], { filename: file })(exports);
  return exports;
}

const { computeKinship } = load("kinshipHelpers.ts");
const { lunarOf } = load("lich-viet/am-lich.ts");
const people = new Map();
const edges = [];
function add(id, gender, order = null, parents = [], year = null) {
  people.set(id, {
    id, full_name: id, gender, birth_order: order, birth_year: year,
    generation: null, is_in_law: false,
  });
  for (const parent of parents)
    edges.push({ type: "biological_child", person_a: parent, person_b: id });
}
function marry(a, b) {
  edges.push({ type: "marriage", person_a: a, person_b: b });
}
function spouse(id, partner) {
  add(partner, people.get(id).gender === "male" ? "female" : "male");
  people.get(partner).is_in_law = true;
  marry(id, partner);
}

add("kỵ", "male");
add("cụ", "male", null, ["kỵ"]);
spouse("cụ", "cụ bà");
add("ông nội", "male", 1, ["cụ"]);
add("em ông", "male", 2, ["cụ"]);
spouse("ông nội", "bà nội");
add("ông ngoại", "male");
spouse("ông ngoại", "bà ngoại");
for (const side of ["nội", "ngoại"]) {
  const parent = ["ông " + side];
  add("anh " + side, "male", 1, parent);
  add("chị " + side, "female", 2, parent);
  add("em trai " + side, "male", 4, parent);
  add("em gái " + side, "female", 5, parent);
  add("nam " + side, "male", null, parent);
  add("nữ " + side, "female", null, parent);
  for (const name of ["anh", "em trai", "nam"])
    spouse(name + " " + side, "vợ " + name + " " + side);
  for (const name of ["chị", "em gái", "nữ"])
    spouse(name + " " + side, "chồng " + name + " " + side);
}
add("bố", "male", 3, ["ông nội"]);
add("mẹ", "female", 3, ["ông ngoại"]);
marry("bố", "mẹ");
spouse("bố", "mẹ khác");
add("tôi", "male", 2, ["bố", "mẹ"], 1995);
add("anh", "male", 1, ["bố", "mẹ khác"], 1993);
add("em", "female", 3, ["bố", "mẹ"], 1996);
spouse("tôi", "vợ");
spouse("anh", "chị dâu");
spouse("em", "em rể");
add("con", "female", null, ["tôi"]);
add("con bác", "female", 5, ["chị nội"], 2000);
add("con bác ngoại", "male", 3, ["anh ngoại"], 2001);
add("con cô", "male", 1, ["em gái nội"], 1990);
add("con dì", "female", null, ["em gái ngoại"], 1989);
add("con cậu", "male", null, ["em trai ngoại"], 1988);
add("con nữ", "female", null, ["nữ ngoại"], 1980);
add("con em", "male", null, ["em"]);
spouse("con bác", "rể bác");
spouse("con cô", "dâu cô");
add("lớn", "female", null, ["em ông"], 1970);
add("bé", "male", null, ["em ông"], 1973);

const cases = [
  // Hai người, cách người thứ nhất gọi người thứ hai và ngược lại.
  ["tôi", "bố", "Bố", "Con"],
  ["tôi", "mẹ", "Mẹ", "Con"],
  ["tôi", "vợ", "Vợ", "Chồng"],
  ["tôi", "anh nội", "Bác", "Cháu"],
  ["tôi", "chị nội", "Bác", "Cháu"],
  ["tôi", "anh ngoại", "Bác", "Cháu"],
  ["tôi", "chị ngoại", "Bác", "Cháu"],
  ["tôi", "em trai nội", "Chú", "Cháu"],
  ["tôi", "em gái nội", "Cô", "Cháu"],
  ["tôi", "em trai ngoại", "Cậu", "Cháu"],
  ["tôi", "em gái ngoại", "Dì", "Cháu"],
  ["tôi", "vợ anh nội", "Bác", "Cháu"],
  ["tôi", "chồng chị nội", "Bác", "Cháu"],
  ["tôi", "vợ anh ngoại", "Bác", "Cháu"],
  ["tôi", "chồng chị ngoại", "Bác", "Cháu"],
  ["tôi", "vợ em trai nội", "Thím", "Cháu"],
  ["tôi", "chồng em gái nội", "Dượng", "Cháu"],
  ["tôi", "vợ em trai ngoại", "Mợ", "Cháu"],
  ["tôi", "chồng em gái ngoại", "Dượng", "Cháu"],
  ["tôi", "nam nội", "Bác/Chú", "Cháu"],
  ["tôi", "nữ nội", "Bác/Cô", "Cháu"],
  ["tôi", "nam ngoại", "Bác/Cậu", "Cháu"],
  ["tôi", "nữ ngoại", "Bác/Dì", "Cháu"],
  ["tôi", "vợ nam nội", "Bác/Thím", "Cháu"],
  ["tôi", "chồng nữ nội", "Bác/Dượng", "Cháu"],
  ["tôi", "vợ nam ngoại", "Bác/Mợ", "Cháu"],
  ["tôi", "chồng nữ ngoại", "Bác/Dượng", "Cháu"],
  ["nam nội", "nữ nội", "Chị/Em", "Anh/Em"],
  ["vợ nam nội", "chồng nữ nội", "Anh/Em rể", "Chị/Em dâu"],
  ["tôi", "anh", "Anh trai", "Em trai"],
  ["tôi", "em", "Em gái", "Anh trai"],
  ["bé", "lớn", "Chị gái", "Em trai"],
  ["tôi", "con bác", "Chị họ", "Em họ"],
  ["tôi", "con bác ngoại", "Anh họ", "Em họ"],
  ["tôi", "con cô", "Em họ", "Anh họ"],
  ["tôi", "con dì", "Em họ", "Anh họ"],
  ["tôi", "con cậu", "Em họ", "Anh họ"],
  ["tôi", "con nữ", "Chị/Em họ", "Anh/Em họ"],
  ["tôi", "ông nội", "Ông nội", "Cháu"],
  ["tôi", "bà nội", "Bà nội", "Cháu"],
  ["tôi", "ông ngoại", "Ông ngoại", "Cháu"],
  ["tôi", "bà ngoại", "Bà ngoại", "Cháu"],
  ["tôi", "cụ", "Cụ ông (ông cố) nội", "Chắt"],
  ["tôi", "cụ bà", "Cụ bà (bà cố) nội", "Chắt"],
  ["tôi", "kỵ", "Kỵ", "Chút"],
  ["con em", "ông nội", "Cụ ông (ông cố) ngoại", "Chắt"],
  ["tôi", "em ông", "Ông Chú", "Cháu"],
  ["vợ", "bố", "Bố chồng", "Con dâu"],
  ["em rể", "mẹ", "Mẹ vợ", "Con rể"],
  ["vợ", "anh", "Anh chồng", "Em dâu"],
  ["em rể", "tôi", "Anh vợ", "Em rể"],
  ["vợ", "chị dâu", "Chị dâu", "Em dâu"],
  ["vợ", "em rể", "Em rể", "Chị dâu"],
  ["vợ", "chị ngoại", "Bác chồng", "Cháu dâu"],
  ["em rể", "em trai ngoại", "Cậu vợ", "Cháu rể"],
  ["vợ", "vợ em trai ngoại", "Mợ", "Cháu dâu"],
  ["vợ", "con bác", "Chị chồng (họ)", "Em dâu (họ)"],
  ["tôi", "rể bác", "Anh rể (họ)", "Em vợ (họ)"],
  ["con", "con bác", "Bác họ", "Cháu họ"],
  ["con", "con cô", "Chú họ", "Cháu họ"],
  ["con", "dâu cô", "Thím họ", "Cháu họ"],
  ["con em", "con cô", "Cậu họ", "Cháu họ"],
  ["con em", "dâu cô", "Mợ họ", "Cháu họ"],
];
const persons = [...people.values()];
function check(a, b, first, second) {
  const result = computeKinship(people.get(a), people.get(b), persons, edges);
  assert.deepEqual([result.aCallsB, result.bCallsA], [first, second], a + " ↔ " + b);
}
for (const [a, b, first, second] of cases) {
  check(a, b, first, second);
  check(b, a, second, first);
}
// Đầu Chi: con gọi Bố, Mẹ; từ đời cháu gọi Ông tổ, Bà tổ.
add("đầu chi", "male", 1);
people.get("đầu chi").note = "Người đứng đầu Chi 1";
spouse("đầu chi", "vợ đầu chi");
add("con đầu chi", "male", 1, ["đầu chi"]);
add("cháu đầu chi", "male", 1, ["con đầu chi"]);
persons.splice(0, persons.length, ...people.values());
check("con đầu chi", "đầu chi", "Bố", "Con");
check("con đầu chi", "vợ đầu chi", "Mẹ", "Con");
check("cháu đầu chi", "đầu chi", "Ông tổ", "Cháu");
check("cháu đầu chi", "vợ đầu chi", "Bà tổ", "Cháu");
console.log(`Đạt • ${cases.length} cặp xưng hô, kiểm cả hai chiều.`);

const dates = [
  // Những năm Tết Việt khác ngày Tết của lịch Trung Quốc.
  ["1903-01-28", 1, 1], ["1935-02-03", 1, 1], ["1965-02-01", 1, 1],
  ["1968-01-29", 1, 1], ["1969-02-16", 1, 1], ["1985-01-21", 1, 1],
  ["2007-02-17", 1, 1], ["2030-02-02", 1, 1], ["2053-02-18", 1, 1],
  // Tháng âm âm số là tháng nhuận, như LunarYear.
  ["1944-06-20", 1, 5], ["1985-03-21", 1, -2], ["2025-07-25", 1, -6],
  ["2033-12-22", 1, -11], ["2054-05-07", 30, 3], ["2054-05-08", 1, 4],
  ["2062-04-09", 30, 2], ["2062-04-10", 1, 3], ["2072-12-09", 1, 11],
];
for (const [iso, day, month] of dates) {
  const am = lunarOf(new Date(iso + "T12:00:00"));
  assert.deepEqual([am.day, am.month, am.leap], [day, Math.abs(month), month < 0], iso);
}

// Đối chứng độc lập theo giờ Việt. Tính thời điểm sóc và trung khí
// bằng lunar-javascript rồi mới làm tròn theo ngày dân sự UTC+7.
const moons = [];
for (let k = -1262; k <= 1262; k++) {
  const t = sky.msaLonT(k * 2 * Math.PI) * 36525;
  moons.push(Math.round(2451545 + t - sky.dtT(t) + 7 / 24));
}
const vn = new Map();
for (let year = 1899; year <= 2100; year++) {
  // 13 trung khí từ đông chí đến đông chí. qiAccurate đã cộng 8 giờ.
  const terms = Array.from({ length: 13 }, (_, i) => {
    const angle = (year - 2000 + (21 + i) / 12) * 2 * Math.PI;
    return Math.round(2451545 + sky.qiAccurate(angle) - 1 / 24);
  });
  const first = moons.findLastIndex(d => d <= terms[0]);
  const end = moons.findLastIndex(d => d <= terms[12]);
  assert([12, 13].includes(end - first));
  // Tháng 11 chứa đông chí. Nếu có 13 tháng, lấy tháng đầu tiên
  // không có trung khí làm tháng nhuận.
  let index = 10;
  let needLeap = end - first === 13;
  for (let i = first; i < end; i++) {
    const leap = needLeap && !terms.some(d => moons[i] <= d && d < moons[i + 1]);
    if (leap) needLeap = false;
    else index++;
    const month = (index - 1) % 12 + 1;
    vn.set(moons[i], [year + Number(index > 12), leap ? -month : month]);
  }
  assert(!needLeap);
}

// Duyệt bảng tháng của thư viện thay vì dựng lại đối tượng Lunar mỗi ngày.
const cn = new Map();
for (let year = 1899; year <= 2101; year++) {
  for (const m of LunarYear.fromYear(year).getMonths()) {
    if (m.getYear() === year) cn.set(m.getFirstJulianDay(), [year, m.getMonth()]);
  }
}
const can = "Canh Tân Nhâm Quý Giáp Ất Bính Đinh Mậu Kỷ".split(" ");
const chi = "Thân Dậu Tuất Hợi Tý Sửu Dần Mão Thìn Tỵ Ngọ Mùi".split(" ");
const start = Date.UTC(1900, 0, 1) / 864e5 + 2440588;
const end = Date.UTC(2101, 0, 1) / 864e5 + 2440588;
let v = [...vn.keys()].findLast(j => j <= start);
let c = [...cn.keys()].findLast(j => j <= start);
let different = 0;
let last;
for (let j = start; j < end; j++) {
  if (vn.has(j)) v = j;
  if (cn.has(j)) c = j;
  const [year, month] = vn.get(v);
  const [cy, cm] = cn.get(c);
  const utc = new Date((j - 2440588) * 864e5);
  const iso = utc.toISOString().slice(0, 10);
  const am = lunarOf(new Date(iso + "T12:00:00"));
  assert(am.day >= 1 && am.day <= 30, iso);
  if (last) {
    if (am.day === 1) assert(last.day === 29 || last.day === 30, iso);
    else assert.equal(am.day, last.day + 1, iso);
  }
  last = am;
  const same = c === v && year === cy && month === cm;
  if (!same) different++;
  const [y, m, d] = same ? [cy, cm, j - c + 1] : [year, month, j - v + 1];
  assert.deepEqual(am, {
    day: d, month: Math.abs(m), leap: m < 0,
    year: can[y % 10] + " " + chi[y % 12],
  }, iso);
}
console.log(`Đạt • ${end - start} ngày, ${end - start - different} trùng lịch Trung Quốc, ${different} khác theo giờ Việt.`);
