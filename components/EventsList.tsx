"use client";
import { tranhNgay } from "./lich/tranh-nen";
import { useEffect, useMemo, useRef, useState } from "react";
import { useUser } from "./UserProvider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { tinhTrang } from "@/utils/deceased";
import {
  CalendarDays,
  Cake,
  Flag,
  Flower,
  Flower2,
  PenLine,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { useMemberListView } from "@/context/MemberListContext";
import CustomEventModal from "./modal/CustomEventModal";
import { getZodiacSign } from "@/utils/dateHelpers";
import {
  canChiNgay,
  congNgay,
  countdown,
  lunarOf,
  ngayAm,
  solarText,
  tenGoi,
  viecSapToi,
  viecTrongNgay,
  type Viec,
  type LoaiViec,
} from "@/utils/lich-viet/viec-ho";
import { iso, parseDay, valid } from "./lich/ngay";
import { useToday } from "./lich/useToday";
import type { DuLieu } from "./lich/du-lieu";
import type { CustomEventRecord } from "@/utils/eventHelpers";
import s from "./lich/ho.module.css";
import t from "./pha-he/tree.module.css";

const labels = {
  gio: "Ngày giỗ",
  sinh: "Sinh nhật",
  rieng: "Việc họ",
  le: "Lễ tết",
};
const week = [
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
  "Chủ nhật",
];
const full = (date: Date) =>
  week[(date.getDay() + 6) % 7] + ", " + solarText(date);
const title = (v: Viec) => ("person" in v ? labels[v.loai] + " " : "") + v.ten;
function lunarLabel(date: Date) {
  const am = lunarOf(date);
  return `${am.day}/${am.month}${am.leap ? " nhuận" : ""} âm lịch`;
}
function Icon({ type }: { type: LoaiViec }) {
  const Glyph = { gio: Flower2, rieng: Flag, sinh: Cake, le: Flower }[type];
  return <Glyph aria-hidden />;
}
export default function EventsList({
  persons,
  customEvents,
  branches = {},
  today: initial,
}: DuLieu) {
  const { user: account, profile } = useUser();
  const user = profile?.is_active ? account : null;
  const annual = useRef<HTMLDialogElement>(null);
  const jumper = useRef<HTMLDetailsElement>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (!opened) return;
    const close = () => annual.current?.close();
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, [opened]);
  const [locMo, moLoc] = useState(false);
  const today = useToday(initial);
  const [picked, pick] = useState<string | null>(null);
  const selected = picked ?? today,
    date = parseDay(selected),
    now = parseDay(today);
  const year = date.getFullYear(),
    month = date.getMonth();
  const [shownYear, setShownYear] = useState(year);
  const [filter, setFilter] = useState<LoaiViec | "">("");
  const [past, setPast] = useState(false);
  const [deceased, setDeceased] = useState(false);
  const [editing, edit] = useState<CustomEventRecord | null | undefined>();
  const { setMemberModalId } = useMemberListView();
  const router = useRouter();
  const detail = useRef<HTMLElement>(null);
  const events = useMemo(() => {
    return (d: Date) =>
      viecTrongNgay(d, persons, customEvents, deceased).filter(
        (v) => !filter || v.loai === filter,
      );
  }, [persons, customEvents, filter, deceased]);
  // Mười hai tháng, kể từ tháng này đi tới (hoặc lùi về), mỗi tháng một ô.
  const months = useMemo(() => {
    if (!opened) return [];
    const from = parseDay(today);
    return Array.from({ length: 12 }, (_, i) => {
      const first = new Date(
        from.getFullYear(),
        from.getMonth() + (past ? -i : i),
        1,
      );
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
      const rows = Array.from({ length: last.getDate() }, (_, n) =>
        congNgay(first, n),
      )
        .filter((d) => (past ? d < from : d >= from))
        .flatMap((d) => events(d).map((v) => ({ v, d })));
      return { first, rows };
    });
  }, [events, today, opened, past]);
  const nearest = past ? undefined : months.find((m) => m.rows.length)?.rows[0];
  const start = new Date(year, month, 1),
    offset = (start.getDay() + 6) % 7;
  const count =
    Math.max(
      5,
      Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7),
    ) * 7;
  function jump(d: Date) {
    annual.current?.close();
    choose(d, true);
  }
  function choose(d: Date, focus = false) {
    const key = iso(d);
    if (!valid(key)) return;
    pick(key === today ? null : key);
    if (focus) requestAnimationFrame(() => detail.current?.focus());
  }
  // Việc sắp tới tính từ hôm nay, theo đúng bộ lọc đang chọn.
  const sap = useMemo(
    () =>
      viecSapToi(
        parseDay(today),
        persons,
        customEvents,
        400,
        filter ? [filter] : undefined,
        deceased,
      ).slice(0, 8),
    [today, persons, customEvents, filter, deceased],
  );
  const current = events(date);
  const holiday = viecTrongNgay(date).find((v) => v.loai === "le");
  return (
    <main className={s.root}>
      <h1 className="sr-only">Lịch họ</h1>
      <section className={s.calendar}>
        <div className={s.month}>
          {user && (
            <div
              className={t.filter + " " + s.loc}
              tabIndex={-1}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) moLoc(false);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                moLoc(false);
                e.currentTarget.querySelector("button")?.focus();
              }}
            >
              <button
                aria-expanded={locMo}
                aria-controls="loc-lich"
                aria-label={
                  "Lọc, đang xem " +
                  (filter ? labels[filter].toLowerCase() : "tất cả")
                }
                data-on={!!filter || deceased}
                onClick={() => moLoc(!locMo)}
              >
                Lọc
              </button>
              <div id="loc-lich" hidden={!locMo} className={t.panel}>
                <div role="group" aria-label="Hiện">
                  <span>Hiện</span>
                  <div>
                    {(["", "le", "gio", "sinh", "rieng"] as const).map((k) => (
                      <button
                        key={k}
                        aria-pressed={filter === k}
                        onClick={() => setFilter(k)}
                      >
                        {k ? labels[k] : "Tất cả"}
                      </button>
                    ))}
                  </div>
                </div>
                <label className={s.toggle}>
                  <input
                    type="checkbox"
                    className="o-tich"
                    checked={deceased}
                    onChange={(e) => setDeceased(e.target.checked)}
                  />
                  Cả sinh nhật người đã mất
                </label>
              </div>
            </div>
          )}
          <div className={s.pager}>
            <button
              className="nut"
              aria-label="Tháng trước"
              onClick={() => choose(new Date(year, month - 1, 1))}
            >
              <ArrowLeft aria-hidden size={28} strokeWidth={2.25} />
            </button>
            <details
              className={s.jump}
              ref={jumper}
              onToggle={() => setShownYear(year)}
              onBlur={(e) => {
                if (
                  e.relatedTarget &&
                  !e.currentTarget.contains(e.relatedTarget)
                )
                  e.currentTarget.open = false;
              }}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.currentTarget.open = false;
                e.currentTarget.querySelector("summary")?.focus();
              }}
            >
              <summary>
                Tháng {month + 1}, {year}
              </summary>
              <div>
                <p>
                  <button
                    className="nut"
                    aria-label="Năm trước"
                    disabled={shownYear <= 1000}
                    onClick={() => setShownYear((y) => y - 1)}
                  >
                    <ArrowLeft aria-hidden size={28} strokeWidth={2.25} />
                  </button>
                  <strong className="so">{shownYear}</strong>
                  <button
                    className="nut"
                    aria-label="Năm sau"
                    disabled={shownYear >= 9999}
                    onClick={() => setShownYear((y) => y + 1)}
                  >
                    <ArrowRight aria-hidden size={28} strokeWidth={2.25} />
                  </button>
                </p>
                {Array.from({ length: 12 }, (_, i) => (
                  <button
                    key={i}
                    aria-current={
                      i === month && shownYear === year ? "date" : undefined
                    }
                    onClick={() => {
                      if (jumper.current) jumper.current.open = false;
                      choose(new Date(shownYear, i, 1));
                    }}
                  >
                    Tháng {i + 1}
                  </button>
                ))}
              </div>
            </details>
            <button
              className="nut"
              aria-label="Tháng sau"
              onClick={() => choose(new Date(year, month + 1, 1))}
            >
              <ArrowRight aria-hidden size={28} strokeWidth={2.25} />
            </button>
          </div>
          <div className={s.phai}>
            {selected !== today && (
              <button className="nut" onClick={() => choose(now)}>
                Hôm nay
              </button>
            )}
            <button
              className="nut"
              onClick={() => {
                history.pushState({ caNam: true }, "", location.href);
                setOpened(true);
                annual.current?.showModal();
              }}
            >
              Cả năm
            </button>
          </div>
        </div>
        <div
          className={s.grid}
          style={{
            gridTemplateRows:
              "auto repeat(" + count / 7 + ", minmax(min-content,1fr))",
          }}
        >
          {week.map((w, i) => (
            <div key={w}>
              <span>{w}</span>
              <b>{i === 6 ? "CN" : "T" + (i + 2)}</b>
            </div>
          ))}
          {Array.from({ length: count }, (_, i) => {
            const d = congNgay(start, i - offset),
              am = lunarOf(d),
              items = events(d),
              key = iso(d);
            return (
              <button
                key={key}
                className={d.getMonth() !== month ? s.outside : undefined}
                aria-current={key === today ? "date" : undefined}
                aria-pressed={key === selected}
                title={items.map(title).join("\n")}
                aria-label={[full(d), ngayAm(d), ...items.map(title)].join(
                  ", ",
                )}
                tabIndex={key === selected ? 0 : -1}
                disabled={!valid(key)}
                onClick={() => choose(d)}
                onKeyDown={(e) => {
                  const move = {
                    ArrowLeft: -1,
                    ArrowRight: 1,
                    ArrowUp: -7,
                    ArrowDown: 7,
                  }[e.key];
                  if (e.altKey || e.ctrlKey || e.metaKey) return;
                  if (e.key === "Enter") {
                    e.preventDefault();
                    choose(d);
                    if (user && !e.repeat) edit(null);
                  } else if (move) {
                    e.preventDefault();
                    const grid = e.currentTarget.parentElement;
                    choose(congNgay(d, move));
                    requestAnimationFrame(() =>
                      grid
                        ?.querySelector<HTMLButtonElement>(
                          '[aria-pressed="true"]',
                        )
                        ?.focus(),
                    );
                  }
                }}
              >
                <span className={s.numbers}>
                  <b className="so">{d.getDate()}</b>
                  <small
                    className={
                      am.day === 1 || am.day === 15 ? s.moon : undefined
                    }
                  >
                    {am.day}
                    {(am.day === 1 || d.getDate() === 1) && "/" + am.month}
                  </small>
                </span>
                <span className={s.names}>
                  {items.slice(0, 2).map((v, j) => (
                    <span key={j} data-kind={v.loai}>
                      <Icon type={v.loai} />
                      <span>{"person" in v ? tenGoi(v.person) : v.ten}</span>
                    </span>
                  ))}
                  {items.length > 2 && <strong>+{items.length - 2}</strong>}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <aside>
        <section
          className={s.detail}
          tabIndex={-1}
          aria-live="polite"
          ref={detail}
        >
          <header
            style={
              {
                "--anh": `url(${tranhNgay(date, holiday?.ten)})`,
              } as React.CSSProperties
            }
          >
            <h2>{full(date)}</h2>
            <p>{ngayAm(date)}</p>
            <p>Ngày {canChiNgay(date)}</p>
          </header>
          {user && (
            <div className={s.viec}>
              <button className="nut chinh" onClick={() => edit(null)}>
                <PenLine aria-hidden /> Ghi việc
              </button>
              <Link
                className="nut"
                href={"/dashboard/events/to-lich?ngay=" + selected}
              >
                <CalendarDays aria-hidden /> Xem tờ lịch
              </Link>
            </div>
          )}
          {!!current.length && (
            <div className={s.items} key={selected + filter + current.length}>
              {current.map((v, i) => {
                const years = v.loai === "gio" ? (v.soNam ?? 0) : 0;
                return (
                  <article key={i}>
                    <Icon type={v.loai} /> {labels[v.loai]}
                    <strong>
                      {v.loai === "le" ? (
                        v.ten
                      ) : (
                        <button
                          className="min-h-12 text-left text-(--son) underline underline-offset-4"
                          onClick={() =>
                            v.loai === "rieng"
                              ? edit(customEvents.find((e) => e.id === v.id))
                              : setMemberModalId(v.person.id)
                          }
                        >
                          {v.ten}
                        </button>
                      )}
                    </strong>
                    {v.loai === "rieng" && (
                      <>
                        <p>{v.location}</p>
                        <p>{v.content}</p>
                      </>
                    )}
                    {v.loai === "sinh" && (
                      <p>
                        {tinhTrang(v.person, now.getFullYear()) === "mat"
                          ? "Đã mất · "
                          : v.tuoi && v.tuoi > 0
                            ? v.tuoi + " tuổi · "
                            : ""}
                        {getZodiacSign(
                          v.person.birth_day,
                          v.person.birth_month,
                        )}
                      </p>
                    )}
                    {years > 0 && <p>{years} năm</p>}
                  </article>
                );
              })}
            </div>
          )}
        </section>
        {!!sap.length && (
          <section className={s.sapToi}>
            <h2>Sắp tới</h2>
            <div>
              {sap.map((v, i) => (
                <button
                  key={i}
                  data-kind={v.loai}
                  onClick={() => choose(v.date, true)}
                >
                  <b>
                    {v.date.getDate()}
                    <small>Th {v.date.getMonth() + 1}</small>
                  </b>
                  <span>
                    <strong>{title(v)}</strong>
                    {lunarLabel(v.date)}
                    {"person" in v && branches[v.person.id]
                      ? " · Chi " + branches[v.person.id]
                      : ""}
                  </span>
                  <em>{countdown(v.offset)}</em>
                </button>
              ))}
            </div>
          </section>
        )}
      </aside>
      <dialog
        className={s.sap}
        ref={annual}
        aria-label="Xem cả năm"
        onClose={() => {
          setOpened(false);
          if (history.state?.caNam) history.back();
        }}
      >
        <div className={s.bar}>
          <h2>{past ? "12 tháng đã qua" : "12 tháng tới"}</h2>
          <button className="nut" onClick={() => setPast(!past)}>
            {past ? "12 tháng tới" : "12 tháng qua"}
          </button>
          <button className="nut" onClick={() => annual.current?.close()}>
            Đóng
          </button>
        </div>
        {nearest && (
          <button className={s.nearest} onClick={() => jump(nearest.d)}>
            <b className="so">{solarText(nearest.d).slice(0, 5)}</b>
            <span>
              <strong>{title(nearest.v)}</strong>
              {full(nearest.d).split(",")[0]}, {lunarLabel(nearest.d)}
            </span>
            <em>
              {countdown(
                Math.round((+nearest.d - +parseDay(today)) / 86400000),
              )}
            </em>
          </button>
        )}
        <div className={s.year}>
          {months.map(({ first, rows }) => (
            <section key={+first} data-empty={!rows.length || undefined}>
              <h3>
                Tháng {first.getMonth() + 1}
                <small>{first.getFullYear()}</small>
              </h3>
              {rows.slice(0, rows.length > 5 ? 4 : 5).map(({ v, d }, i) => (
                <button
                  key={i}
                  data-kind={v.loai}
                  title={title(v)}
                  onClick={() => jump(d)}
                >
                  <b className="so">{d.getDate()}</b>
                  <span>{title(v)}</span>
                </button>
              ))}
              {rows.length > 5 && (
                <button className={s.more} onClick={() => jump(rows[4].d)}>
                  Còn {rows.length - 4} việc, xem trên lịch
                </button>
              )}
            </section>
          ))}
        </div>
      </dialog>
      {editing !== undefined && (
        <CustomEventModal
          eventToEdit={editing}
          selected={selected}
          onClose={() => {
            edit(undefined);
            if (history.state?.ghiViec) history.back();
          }}
          onSuccess={(day) => {
            if (day) {
              pick(day === today ? null : day);
              setFilter("");
            }
            router.refresh();
          }}
        />
      )}
    </main>
  );
}
