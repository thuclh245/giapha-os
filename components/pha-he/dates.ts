import { daMat } from "@/utils/deceased";
import { lunarOf, solarText } from "@/utils/lich-viet/viec-ho";
import type { Person } from "@/types";

export function lunar(y: number | null, m: number | null, d: number | null) {
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  const am = lunarOf(date);
  return { ...am, number: y - Number(m <= 2 && am.month >= 11) };
}
export function lunarText(am: ReturnType<typeof lunar>) {
  return am
    ? `${am.day}/${am.month}${am.leap ? " nhuận" : ""}/${am.number}`
    : null;
}
export function solarDeath(p: Person) {
  const { death_lunar_year: y, death_lunar_month: m, death_lunar_day: d } = p;
  if (!y || !m || !d) return null;
  // The stored date has no leap flag. Match the regular lunar month.
  for (let i = 0; i < 65; i++) {
    const date = new Date(y, m - 1, d + i);
    const am = lunar(date.getFullYear(), date.getMonth() + 1, date.getDate());
    if (am && !am.leap && am.number === y && am.month === m && am.day === d)
      return solarText(date);
  }
  return null;
}
export function age(p: Person, today: Date | null) {
  const deceased = daMat(p);
  const y = deceased ? p.death_year : today?.getFullYear();
  if (!p.birth_year || !y) return null;
  const m = deceased ? p.death_month : today!.getMonth() + 1,
    d = deceased ? p.death_day : today!.getDate();
  const before =
    m &&
    d &&
    p.birth_month &&
    p.birth_day &&
    (m < p.birth_month || (m === p.birth_month && d < p.birth_day));
  return y - p.birth_year - Number(!!before);
}
