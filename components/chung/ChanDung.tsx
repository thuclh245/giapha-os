"use client";
import { useState } from "react";
import { daMat } from "@/utils/deceased";
import type { Person } from "@/types";
import s from "../danh-sach/anh.module.css";

type Nguoi = Pick<Person, "id" | "gender" | "generation" | "is_deceased"> &
  Partial<Person>;

/** Ảnh thật, hoặc hình tượng trưng: trúc cho nam, sen cho nữ. Không vẽ mặt thay các cụ. */
export function ChanDung({
  person: p,
  className = "",
}: {
  person: Nguoi;
  className?: string;
}) {
  const [hong, loi] = useState<string>();
  const anh = p.avatar_url?.trim();
  const that = anh && anh !== hong;
  const mat = daMat({
    death_lunar_year: null,
    death_lunar_month: null,
    death_lunar_day: null,
    death_year: null,
    death_month: null,
    death_day: null,
    ...p,
  });
  const gioi =
    p.gender === "female" ? "nu" : p.gender === "male" ? "nam" : null;
  const src = that
    ? anh
    : gioi
      ? `/giao-dien/danh-sach/trong-${gioi}.webp`
      : null;
  const khung = mat ? "mat" : gioi;
  return (
    <span
      aria-hidden="true"
      className={`chan-dung ${s.anh} ${className}`}
      data-khung={khung}
    >
      <span>
        {src && (
          // eslint-disable-next-line @next/next/no-img-element -- Ảnh gia đình có thể ở bất kỳ máy chủ nào.
          <img
            key={src}
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            onError={that ? () => loi(anh) : undefined}
          />
        )}
      </span>
    </span>
  );
}
export default ChanDung;
