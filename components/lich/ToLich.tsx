"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import NgayDuong from "../lich/NgayDuong";
import {
  useState,
  useRef,
  useEffect,
  type CSSProperties,
  type ReactNode,
} from "react";
import Link from "next/link";
import { vanNien } from "@/utils/lich-viet/van-nien";
import { congNgay, viecTrongNgay } from "@/utils/lich-viet/viec-ho";
import type { DuLieu } from "./du-lieu";
import { iso, parseDay, valid } from "./ngay";
import { useToday } from "./useToday";
import { tranhNgay } from "./tranh-nen";
import s from "./to.module.css";

const months = [
  "Một",
  "Hai",
  "Ba",
  "Tư",
  "Năm",
  "Sáu",
  "Bảy",
  "Tám",
  "Chín",
  "Mười",
  "Mười Một",
  "Mười Hai",
];
const animals: Record<string, string> = {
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
function animal(name: string) {
  const file = animals[name.split(" ").at(-1)!];
  return (
    <i
      aria-hidden
      className={s.giap}
      style={{ maskImage: "url(/giao-dien/lich/con-giap/" + file + ".svg)" }}
    />
  );
}
export const verses = {
  tet: ["Mùng một Tết cha,", "mùng hai Tết mẹ,", "mùng ba Tết thầy."],
  "hung-vuong": [
    "Dù ai đi ngược về xuôi,",
    "nhớ ngày Giỗ Tổ",
    "mùng mười tháng Ba.",
  ],
  "trung-thu": [],
};
function cell(label: string, value: ReactNode) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
function Sheet({
  value,
  persons,
  customEvents,
  old,
}: { value: string; old?: boolean } & Pick<
  DuLieu,
  "persons" | "customEvents"
>) {
  const date = parseDay(value);
  const d = vanNien(date, viecTrongNgay(date, persons, customEvents));
  const { am, canChi, tiet, hoangDao, huong } = d;
  const holiday = d.viec.find((v) => v.loai === "le")?.ten;
  const le =
    holiday === "Giỗ Tổ Hùng Vương"
      ? "hung-vuong"
      : holiday === "Tết Trung thu"
        ? "trung-thu"
        : ["Giao thừa", "Mùng Một Tết", "Mùng Hai Tết", "Mùng Ba Tết"].includes(
              holiday ?? "",
            )
          ? "tet"
          : undefined;
  const image = tranhNgay(date, holiday);
  const message = d.viec
    .filter((v) => v.loai === "gio" || v.loai === "le")
    .map((v) => (v.loai === "gio" ? "Giỗ " + v.ten : v.ten))
    .join(" · ");
  return (
    <article
      data-tranh=""
      data-le={le}
      aria-hidden={old}
      className={old ? s.cu : undefined}
      style={{ "--anh": "url(" + image + ")" } as CSSProperties}
    >
      <div className={[s.muc, !d.thuSo || holiday ? s.nghi : ""].join(" ")}>
        <section className={s.duong} aria-label="Dương lịch">
          <h1>
            <span>Tháng {months[d.thang - 1]}</span>{" "}
            <span className={s.nam}>{d.nam}</span>
          </h1>
          <div className={s.capNgay}>
            <div className={s.ngay}>{d.ngay}</div>
            <div className={s.amGon} aria-hidden="true">
              <span className={s.ngay}>{am.ngay}</span>
              Âm lịch
            </div>
          </div>
          <p className={s.thu}>{d.thu}</p>
          <strong title={message}>{message}</strong>
          <p className={s.cau}>{(le ? verses[le] : d.cau).join("\n")}</p>
        </section>
        <section className={s.am} aria-label="Âm lịch">
          <div className={s.thang}>
            <div className={s.ngay}>{am.ngay}</div>
            <div>
              <h2>
                {am.tenThang.replace(/^t/, "T")}{" "}
                <small>({am.thangDu ? "đủ" : "thiếu"})</small>
              </h2>
              <p>
                Âm lịch · Năm <b>{canChi.nam}</b>
              </p>
            </div>
            <div className={s.huy}>{animal(canChi.nam)}</div>
            <p>
              Ngày <b>{hoangDao.tot ? "hoàng" : "hắc"} đạo</b>, sao{" "}
              {hoangDao.than}
            </p>
          </div>
          <dl className={s.chinh}>
            {cell(
              "Ngày",
              <>
                {animal(canChi.ngay)}
                {canChi.ngay}
              </>,
            )}
            {cell("Tháng", canChi.thang)}
            {cell("Giờ đầu", canChi.gioDau)}
          </dl>
          <dl>
            {cell(tiet.batDau ? "Vào tiết" : "Tiết", tiet.ten)}
            {cell("Ngũ hành", d.napAm)}
            {cell("Trực", d.truc)}
            {cell("Sao", d.sao)}
            {cell("Hỷ thần", huong.hyThan)}
            {cell("Tài thần", huong.taiThan)}
          </dl>
        </section>
        <section className={s.gio}>
          <h2>Giờ hoàng đạo</h2>
          {d.gioTot.map((g) => (
            <p key={g.ten}>
              <b>{g.ten}</b>
              {g.tu}–{g.den} giờ
            </p>
          ))}
        </section>
        <p className={s.mep}>
          Ngày thứ {d.thuTuNgay} trong năm · Xung tuổi {d.xungTuoi} · Theo lệ
          xưa, để tham khảo
        </p>
      </div>
    </article>
  );
}
export default function ToLich({
  tv,
  preview,
  ...data
}: DuLieu & { tv?: boolean; preview?: string }) {
  const today = useToday(data.today);
  const [picked, pick] = useState(
    valid(preview) && preview !== data.today ? preview : null,
  );
  const value = picked ?? today;
  const [reset, setReset] = useState(0);
  const [old, setOld] = useState<string | null>(null);
  const start = useRef<{
    x: number;
    y: number;
    id: number;
    edge: boolean;
  } | null>(null);
  function change(next: string) {
    if (!valid(next)) return;
    if (
      next !== value &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      setOld(value);
    pick(next === today ? null : next);
  }
  const move = (n: number) => change(iso(congNgay(parseDay(value), n)));
  useEffect(() => {
    if (!old) return;
    const id = setTimeout(() => setOld(null), 460);
    return () => clearTimeout(id);
  }, [old]);
  useEffect(() => {
    if (tv) return;
    function key(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return;
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <main
      className={s.root}
      data-tv={tv || undefined}
      aria-label="Tờ lịch từng ngày"
    >
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-1 bg-(--lua-nen)"
      />
      {!tv && (
        <div className={s.chon}>
          <Link className="nut" href="/dashboard/events">
            Về Lịch họ
          </Link>
          <span>
            <button
              className="nut"
              aria-label="Hôm trước"
              onClick={() => move(-1)}
            >
              <ArrowLeft aria-hidden size={28} strokeWidth={2.25} />
            </button>
            <NgayDuong key={value + reset} value={value} onChange={change} />
            <button
              className="nut"
              aria-label="Hôm sau"
              onClick={() => move(1)}
            >
              <ArrowRight aria-hidden size={28} strokeWidth={2.25} />
            </button>
            <button
              className="nut"
              onClick={() => {
                setReset((n) => n + 1);
                change(today);
              }}
            >
              Hôm nay
            </button>
          </span>
        </div>
      )}
      <div
        className={s.bloc}
        aria-live="polite"
        onPointerDown={(e) => {
          if (tv || !e.isPrimary || e.button !== 0) return;
          start.current = {
            x: e.clientX,
            y: e.clientY,
            id: e.pointerId,
            edge:
              e.currentTarget.getBoundingClientRect().bottom - e.clientY < 48,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerCancel={() => (start.current = null)}
        onPointerUp={(e) => {
          const p = start.current;
          if (!p || p.id !== e.pointerId) return;
          start.current = null;
          const dx = e.clientX - p.x,
            dy = e.clientY - p.y;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy))
            move(dx < 0 ? 1 : -1);
          else if (Math.abs(dy) > 45) move(dy < 0 ? 1 : -1);
          else if (p.edge && Math.hypot(dx, dy) < 12) move(1);
        }}
      >
        <Sheet {...data} value={value} />
        {old && <Sheet key={old} {...data} value={old} old />}
      </div>
    </main>
  );
}
