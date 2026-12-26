import { daMat } from "@/utils/deceased";
import type { Person } from "@/types";
import type { CustomEventRecord } from "@/utils/eventHelpers";
import { lunarOf } from "./am-lich";
export { lunarOf };

export type SuKienRieng = Omit<CustomEventRecord, "created_by"> &
  Partial<Pick<CustomEventRecord, "created_by">>;
export type Viec =
  | { loai: "gio"; soNam: number | null; ten: string; person: Person }
  | { loai: "sinh"; ten: string; person: Person; tuoi: number | null }
  | ({ loai: "rieng"; ten: string } & SuKienRieng)
  | { loai: "le"; ten: string };
export type LoaiViec = Viec["loai"];
export type ViecSapToi = Viec & { date: Date; offset: number };

// Date biểu diễn ngày dân sự bằng các trường địa phương như lịch trên trình duyệt.
const lichVN = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function homNayVN(): Date {
  const [y, m, d] = lichVN.format(new Date()).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const tenGoi = (person: Pick<Person, "full_name">) =>
  person.full_name.trim().split(/\s+/).at(-1) || "?";

// lunarOf trả năm Can Chi. Tháng 11, 12 âm đầu năm dương vẫn thuộc năm trước.
function namAm(date: Date, am: ReturnType<typeof lunarOf>) {
  return date.getFullYear() - (date.getMonth() < 2 && am.month >= 11 ? 1 : 0);
}

function ngayMatDuong(p: Person) {
  const { death_year: y, death_month: m, death_day: d } = p;
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  )
    return null;
  const am = lunarOf(date);
  return { day: am.day, month: am.month, year: namAm(date, am) };
}

function ngayGio(p: Person) {
  if (!daMat(p)) return null;

  if (p.death_lunar_day && p.death_lunar_month)
    return {
      day: p.death_lunar_day,
      month: p.death_lunar_month,
      year: p.death_lunar_year ?? ngayMatDuong(p)?.year ?? null,
    };
  return ngayMatDuong(p);
}

export function withMemorial(p: Person, referenceYear?: number): Person;
export function withMemorial(p: Person): Person {
  const am = ngayGio(p);
  if (!am) return p;
  return {
    ...p,
    death_lunar_day: am.day,
    death_lunar_month: am.month,
    death_lunar_year: am.year,
  };
}

function dungGio(
  date: Date,
  am: ReturnType<typeof lunarOf>,
  gio: ReturnType<typeof ngayGio>,
  person: Person,
) {
  return (
    !!gio &&
    (!person.birth_year || date.getFullYear() >= person.birth_year) &&
    (!person.death_year ||
      date.getFullYear() > person.death_year ||
      (date.getFullYear() === person.death_year &&
        date.getMonth() + 1 >= (person.death_month ?? 1))) &&
    (gio.year == null || namAm(date, am) > gio.year) &&
    !am.leap &&
    gio.month === am.month &&
    (gio.day === am.day ||
      (gio.day === 30 && am.day === 29 && lunarOf(congNgay(date, 1)).day === 1))
  );
}
export function nextMemorial(person: Person, from = homNayVN()) {
  const gio = ngayGio(person);
  if (!gio) return null;
  for (let offset = 0; offset < 400; offset++) {
    const date = congNgay(from, offset);
    if (dungGio(date, lunarOf(date), gio, person)) return { date, offset };
  }
  return null;
}
export const solarText = (date: Date) =>
  date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
export const countdown = (days: number) =>
  days === 0 ? "Hôm nay" : days === 1 ? "Ngày mai" : `Còn ${days} ngày`;
export const congNgay = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
export const cachNgay = (from: Date, to: Date) =>
  Math.round(
    (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
      Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
      864e5,
  );

export const namSinhMat = (p: Person) =>
  daMat(p)
    ? `${p.birth_year ?? "?"} – ${p.death_year ?? p.death_lunar_year ?? "?"}`
    : p.birth_year
      ? `Sinh ${p.birth_year}`
      : "";

const leAm: Record<string, string> = {
  "1/1": "Mùng Một Tết",
  "2/1": "Mùng Hai Tết",
  "3/1": "Mùng Ba Tết",
  "15/1": "Rằm tháng Giêng",
  "3/3": "Tết Hàn thực",
  "10/3": "Giỗ Tổ Hùng Vương",
  "5/5": "Tết Đoan Ngọ",
  "15/7": "Lễ Vu Lan",
  "15/8": "Tết Trung thu",
  "23/12": "Ông Công ông Táo",
};
const leDuong: Record<string, string> = {
  "1/1": "Tết Dương lịch",
  "8/3": "Quốc tế Phụ nữ",
  "30/4": "Ngày Thống nhất",
  "1/5": "Quốc tế Lao động",
  "2/9": "Quốc khánh",
  "20/10": "Phụ nữ Việt Nam",
  "20/11": "Nhà giáo Việt Nam",
};

function birthday(p: Person, date: Date) {
  if (p.birth_year && date.getFullYear() < p.birth_year) return false;
  if (p.birth_month === date.getMonth() + 1 && p.birth_day === date.getDate())
    return true;
  // Sinh ngày 29/2 thì nhắc vào 1/3 trong năm thường.
  return (
    p.birth_month === 2 &&
    p.birth_day === 29 &&
    date.getMonth() === 2 &&
    date.getDate() === 1 &&
    new Date(date.getFullYear(), 2, 0).getDate() === 28
  );
}

// Lịch TV vẫn truyền năm tham chiếu. Không dùng năm đó làm năm mất.
export function viecTrongNgay(
  date: Date,
  persons?: readonly Person[],
  customEvents?: readonly SuKienRieng[],
  includeDeceased?: boolean,
  referenceYear?: number,
): Viec[];
export function viecTrongNgay(
  date: Date,
  persons: readonly Person[] = [],
  customEvents: readonly SuKienRieng[] = [],
  includeDeceased = false,
): Viec[] {
  const am = lunarOf(date),
    mai = lunarOf(congNgay(date, 1)),
    viec: Viec[] = [];
  const cuoiThang = mai.day === 1;
  if (!am.leap)
    for (const person of persons) {
      const gio = ngayGio(person);
      if (gio && dungGio(date, am, gio, person))
        viec.push({
          loai: "gio",
          ten: person.full_name,
          person,
          soNam: gio.year == null ? null : namAm(date, am) - gio.year,
        });
    }
  for (const e of customEvents) {
    const [y, m, d] = e.event_date.slice(0, 10).split("-").map(Number);
    if (
      date.getFullYear() === y &&
      date.getMonth() + 1 === m &&
      date.getDate() === d
    )
      viec.push({ loai: "rieng", ten: e.name, ...e });
  }
  for (const person of persons)
    if (birthday(person, date) && (includeDeceased || !daMat(person)))
      viec.push({
        loai: "sinh",
        ten: person.full_name,
        person,
        tuoi: person.birth_year ? date.getFullYear() - person.birth_year : null,
      });
  const le =
    !am.leap &&
    (am.month === 12 && cuoiThang
      ? "Giao thừa"
      : leAm[`${am.day}/${am.month}`]);
  const solar = leDuong[`${date.getDate()}/${date.getMonth() + 1}`];
  if (le) viec.push({ loai: "le", ten: le });
  if (solar) viec.push({ loai: "le", ten: solar });
  return viec;
}
// Việc trong khoảng [from, from + days], sớm trước.
export function viecSapToi(
  from = homNayVN(),
  persons: readonly Person[] = [],
  customEvents: readonly SuKienRieng[] = [],
  days = 60,
  loai: readonly string[] = ["gio", "rieng", "sinh", "le"],
  includeDeceased = false,
) {
  const list: ViecSapToi[] = [];
  const calendar = persons.map(withMemorial);
  for (let i = 0; i <= days; i++) {
    const date = congNgay(from, i);
    for (const v of viecTrongNgay(
      date,
      calendar,
      customEvents,
      includeDeceased,
    ))
      if (loai.includes(v.loai)) list.push({ ...v, date, offset: i });
  }
  return list;
}

const CAN = [
    "Giáp",
    "Ất",
    "Bính",
    "Đinh",
    "Mậu",
    "Kỷ",
    "Canh",
    "Tân",
    "Nhâm",
    "Quý",
  ],
  CHI = [
    "Tý",
    "Sửu",
    "Dần",
    "Mão",
    "Thìn",
    "Tỵ",
    "Ngọ",
    "Mùi",
    "Thân",
    "Dậu",
    "Tuất",
    "Hợi",
  ];
export function canChiNgay(date: Date) {
  const jd =
    Math.round(
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5,
    ) + 2440588;
  return `${CAN[(jd + 9) % 10]} ${CHI[(jd + 1) % 12]}`;
}
export const tenThangAm = (m: number) =>
  m === 1 ? "tháng Giêng" : m === 12 ? "tháng Chạp" : `tháng ${m}`;
export const tenNgayAm = (d: number) =>
  d <= 10 ? `Mùng ${d}` : d === 15 ? "Rằm" : `Ngày ${d}`;
export const ngayAm = (date: Date) => {
  const a = lunarOf(date);
  return `${tenNgayAm(a.day)} ${tenThangAm(a.month)}${a.leap ? " nhuận" : ""} năm ${a.year}`;
};

// Tivi hôm nay nên mang vẻ nào: tet > gio > rieng > ram > thuong; sapToi là việc họ trong 7 ngày tới.
export function cheDoNgay(
  date = homNayVN(),
  persons: readonly Person[] = [],
  customEvents: readonly SuKienRieng[] = [],
) {
  const am = lunarOf(date),
    viec = viecTrongNgay(date, persons, customEvents),
    coi = (l: LoaiViec) => viec.some((v) => v.loai === l);
  const tet =
    !am.leap &&
    ((am.month === 12 && am.day >= 23) || (am.month === 1 && am.day <= 7));
  const kieu: "tet" | "gio" | "rieng" | "ram" | "thuong" = tet
    ? "tet"
    : coi("gio")
      ? "gio"
      : coi("rieng")
        ? "rieng"
        : am.day === 15 || am.day === 1
          ? "ram"
          : "thuong";
  return {
    kieu,
    viec,
    sapToi: viecSapToi(congNgay(date, 1), persons, customEvents, 6, [
      "gio",
      "rieng",
    ]).map((v) => ({ ...v, offset: v.offset + 1 })),
  };
}
