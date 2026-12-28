import type { Person } from "@/types";

type DeathInfo = Pick<
  Person,
  | "is_deceased"
  | "death_year"
  | "death_month"
  | "death_day"
  | "death_lunar_year"
  | "death_lunar_month"
  | "death_lunar_day"
>;

// Hồ sơ nhập từ bản sao lưu có thể thiếu cờ dù đã ghi ngày mất.
export function daMat(p: DeathInfo) {
  return Boolean(
    p.is_deceased ||
    p.death_year ||
    p.death_month ||
    p.death_day ||
    p.death_lunar_year ||
    p.death_lunar_month ||
    p.death_lunar_day,
  );
}

export function forDisplay<T extends DeathInfo>(p: T): T {
  return daMat(p) && !p.is_deceased ? { ...p, is_deceased: true } : p;
}

export type TinhTrang = "song" | "mat" | "chua-ro";
/** Chỉ nói "còn sống" khi có căn cứ: có năm sinh và chưa quá 100 tuổi. Thiếu thông tin thì là "chưa rõ". */
export function tinhTrang(
  p: Parameters<typeof daMat>[0] & { birth_year?: number | null },
  nam = new Date(Date.now() + 7 * 3600000).getUTCFullYear(), // Việt Nam (UTC+7)
): TinhTrang {
  if (daMat(p)) return "mat";
  return p.birth_year && nam - p.birth_year <= 100 ? "song" : "chua-ro";
}
