import { congNgay, lunarOf } from "@/utils/lich-viet/viec-ho";

export function iso(d: Date) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}
export function parseDay(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function valid(s?: string): s is string {
  return (
    typeof s === "string" &&
    /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
    iso(parseDay(s)) === s
  );
}

// Năm âm bắt đầu vào tháng Một hoặc tháng Hai dương lịch.
export function solarFor(
  day: number,
  month: number,
  year: number,
  leap: boolean,
) {
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || !day || !month)
    return "";
  const start = new Date(year, 0, 1);
  let inYear = false;
  for (let i = 0; i < 450; i++) {
    const date = congNgay(start, i),
      am = lunarOf(date);
    if (am.day === 1 && am.month === 1 && !am.leap) {
      if (inYear) break;
      inYear = true;
    }
    if (inYear && am.day === day && am.month === month && am.leap === leap)
      return iso(date);
  }
  return "";
}
