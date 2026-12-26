"use client";

import { useEffect, useMemo, useRef } from "react";
import type { DuLieu } from "@/components/lich/du-lieu";
import { parseDay } from "@/components/lich/ngay";
import { verses } from "@/components/lich/ToLich";
import { tranhNgay } from "@/components/lich/tranh-nen";
import { vanNien } from "@/utils/lich-viet/van-nien";
import { congNgay, viecTrongNgay, type Viec } from "@/utils/lich-viet/viec-ho";
import s from "./lich.module.css";

const thang = "Một|Hai|Ba|Tư|Năm|Sáu|Bảy|Tám|Chín|Mười|Mười Một|Mười Hai".split(
  "|",
);
const giap: Record<string, string> = {
  Tý: "ty",
  Sửu: "suu",
  Dần: "dan",
  Mão: "mao",
  Thìn: "thin",
  Tỵ: "ti",
  Ngọ: "ngo",
  Mùi: "mui",
  Thân: "than",
  Dậu: "dau",
  Tuất: "tuat",
  Hợi: "hoi",
};

function ConGiap({ ten }: { ten: string }) {
  const file = giap[ten.split(" ").at(-1)!];
  return (
    file && (
      <i
        aria-hidden
        style={{ maskImage: `url(/giao-dien/lich/con-giap/${file}.svg)` }}
      />
    )
  );
}

export function tranhLichTV(ngay: number, thang: number, le = "") {
  const hoi =
    le === "Giỗ Tổ Hùng Vương"
      ? "hung-vuong"
      : le === "Tết Trung thu"
        ? "trung-thu"
        : ["Giao thừa", "Mùng Một Tết", "Mùng Hai Tết", "Mùng Ba Tết"].includes(
              le,
            )
          ? "tet"
          : "";
  if (hoi) return `/giao-dien/lich/le/${hoi}.webp`;
  const mua =
    thang >= 11 || thang === 1
      ? ["cai-vang", "lau-trang"]
      : thang <= 4
        ? ["dao-phai", "mai-vang"]
        : null;
  if (mua && (ngay % 5 === 1 || ngay % 5 === 3))
    return `/giao-dien/trinh-chieu/lich/${mua[ngay % 5 === 1 ? 0 : 1]}.webp`;
  return tranhNgay(ngay, thang);
}

function tenViec(v: Viec) {
  return (
    (v.loai === "gio" ? "Giỗ " : v.loai === "sinh" ? "Sinh nhật " : "") + v.ten
  );
}

function lapLich(
  today: string,
  persons: DuLieu["persons"],
  events: DuLieu["customEvents"],
) {
  const date = parseDay(today);
  const d = vanNien(date, viecTrongNgay(date, persons, events));
  const le = d.viec.find((v) => v.loai === "le")?.ten;
  const sap: string[] = [];
  for (
    let i = 1;
    i <= 60 && sap.length < 3 && (persons.length || events.length);
    i++
  ) {
    const next = congNgay(date, i);
    for (const v of viecTrongNgay(
      next,
      persons,
      events,
      false,
      date.getFullYear(),
    )) {
      if (v.loai !== "le")
        sap.push(`${next.getDate()}/${next.getMonth() + 1}  ·  ${tenViec(v)}`);
      if (sap.length === 3) break;
    }
  }
  const viec = [...d.viec].sort(
    (a, b) => Number(b.loai === "le") - Number(a.loai === "le"),
  );
  const anh = tranhLichTV(d.ngay, d.thang, le);
  const hoi = anh.match(/\/le\/(.+)\.webp/)?.[1] as
    keyof typeof verses | undefined;
  return { d, sap, viec, anh, cau: hoi ? verses[hoi] : d.cau };
}

export default function LichTV({
  data: { persons, customEvents },
  today,
}: {
  data: DuLieu;
  today: string;
}) {
  const { d, sap, viec, anh, cau } = useMemo(
    () => lapLich(today, persons, customEvents),
    [today, persons, customEvents],
  );
  const { am, canChi, tiet, hoangDao, huong } = d;
  const trang = am.ngay === 1 ? "Mùng một" : am.ngay === 15 ? "Rằm" : "";
  const nen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function sync() {
      if (nen.current)
        nen.current.style.animationPlayState = document.hidden
          ? "paused"
          : "running";
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return (
    <div className={s.stage}>
      <article
        className={s.sheet}
        data-hoi={anh.includes("/le/") || undefined}
        aria-label="Lịch hôm nay"
      >
        <div
          ref={nen}
          className={s.art}
          style={{ backgroundImage: `url(${anh})` }}
        />
        <section className={s.sun} aria-label="Dương lịch">
          <h1>
            Tháng {thang[d.thang - 1]} <span>{d.nam}</span>
          </h1>
          <time dateTime={today}>{d.ngay}</time>
          <h2>{d.thu}</h2>
          {viec.length > 0 && (
            <strong>
              {viec.slice(0, 2).map((v, i) => (
                <span key={i}>{tenViec(v)}</span>
              ))}
              {viec.length > 2 && <small>Và {viec.length - 2} việc khác</small>}
            </strong>
          )}
          {viec.length < 2 && cau.length > 0 && <p>{cau.join("\n")}</p>}
        </section>
        <section className={s.moon} aria-label="Âm lịch">
          <header>
            <b>{am.ngay}</b>
            <div>
              <p>
                Âm lịch
                {trang && (
                  <em data-ram={am.ngay === 15 || undefined}>{trang}</em>
                )}
              </p>
              <h2>{am.tenThang.replace(/^t/, "T")}</h2>
              <p>
                Năm <b>{canChi.nam}</b> · Tháng {am.thangDu ? "đủ" : "thiếu"}
              </p>
            </div>
            <ConGiap ten={canChi.nam} />
          </header>
          <div className={s.chi}>
            <h2>
              <ConGiap ten={canChi.ngay} />
              Ngày {canChi.ngay}
            </h2>
            <p>
              Tháng <b>{canChi.thang}</b> · Giờ đầu <b>{canChi.gioDau}</b>
            </p>
            <p>
              Ngày {hoangDao.tot ? "hoàng" : "hắc"} đạo · Sao {hoangDao.than}
            </p>
          </div>
          <div>
            <h2 className={s.rule}>Giờ hoàng đạo</h2>
            <div className={s.hours}>
              {d.gioTot.map((g) => (
                <p key={g.ten}>
                  <b>{g.ten}</b> {g.tu}–{g.den} giờ
                </p>
              ))}
            </div>
          </div>
          <div className={s.notes}>
            <p>
              {tiet.batDau ? "Vào tiết" : "Tiết"} <b>{tiet.ten}</b> · Trực{" "}
              <b>{d.truc}</b> · Sao <b>{d.sao}</b>
            </p>
            <p>
              Ngũ hành <b>{d.napAm}</b> · Xung tuổi <b>{d.xungTuoi}</b>
            </p>
            <p>
              Hỷ thần <b>{huong.hyThan}</b> · Tài thần <b>{huong.taiThan}</b>
            </p>
            <small>
              Ngày thứ {d.thuTuNgay} trong năm · Theo lệ xưa, để tham khảo
            </small>
          </div>
          {sap.length > 0 && (
            <aside>
              <h2 className={s.rule}>Sắp tới trong họ</h2>
              {sap.map((v, i) => (
                <p key={i}>{v}</p>
              ))}
            </aside>
          )}
        </section>
      </article>
    </div>
  );
}
