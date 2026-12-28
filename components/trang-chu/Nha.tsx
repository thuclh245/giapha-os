import { tinhTrang } from "@/utils/deceased";
import Image from "next/image";
import Link from "next/link";
import config from "@/app/config";
import type { Person, Relationship } from "@/types";
import { forest } from "../pha-he/layout";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import {
  homNayVN,
  solarText,
  ngayAm,
  countdown,
  viecSapToi,
  type SuKienRieng,
  type ViecSapToi,
} from "@/utils/lich-viet/viec-ho";
import PhongCanh from "./PhongCanh";
import TimTen from "./TimTen";
import DoiNgay from "./DoiNgay";
import { iso } from "../lich/ngay";
import s from "./Nha.module.css";

/** Mọi nơi bấm vào một người đều mở cuốn thư, phía sau là cây đang đứng ở người đó. */
const profile = (p: Person) =>
  `/dashboard/members?view=hall&id=${p.id}&memberModalId=${p.id}`;
function Viec({ v }: { v: ViecSapToi }) {
  return (
    <Link href={"person" in v ? profile(v.person) : "/dashboard/events"}>
      {v.loai === "gio" ? "Giỗ " : v.loai === "sinh" ? "Sinh nhật " : ""}
      {v.ten}
      {v.loai === "sinh" &&
        tinhTrang(v.person, v.date.getFullYear()) === "mat" &&
        " (đã mất)"}
    </Link>
  );
}

// Ưu tiên đời đã ghi. Khi thiếu, đi từ từng gốc qua vợ chồng và các con.
function phanDoi(people: Person[], relationships: Relationship[]) {
  const map = new Map(people.map((p) => [p.id, p]));
  const data = forest(
    people,
    normalizeFamilyRelationships(relationships, map),
    null,
  );
  const roots = data.roots.map((g) => g.people[0]);
  const root =
    roots.length === 1 ? roots[0] : people.length === 1 ? people[0] : null;
  const levels = new Map<string, number>();
  for (const p of people) {
    const g = data.owner.get(p.id);
    levels.set(
      p.id,
      p.generation ?? g?.people[0].generation ?? (g?.depth ?? 0) + 1,
    );
  }
  const groups = new Map<number, Person[]>();
  for (const p of people) {
    const g = levels.get(p.id)!;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(p);
  }
  return {
    branches: new Map(people.map((p) => [p.id, data.owner.get(p.id)?.branch])),
    surname: data.surname,
    root,
    roots,
    levels,
    groups: [...groups].sort(([a], [b]) => a - b),
  };
}

interface Props {
  people: Person[];
  relationships: Relationship[];
  events: SuKienRieng[];
  show: boolean;
}
export default function Nha({ people, relationships, events, show }: Props) {
  const { branches, surname, root, roots, levels, groups } = phanDoi(
    people,
    relationships,
  );
  const today = homNayVN();
  const holiday = viecSapToi(today, [], [], 120, ["le"])[0];
  const upcoming = viecSapToi(
    today,
    people,
    events,
    400,
    ["gio", "rieng", "sinh"],
    true,
  );
  const next = upcoming.slice(0, 4);
  // Việc của họ đứng trước, rồi tới ngày lễ. Không có thì để trống, không ghi chữ thay.
  const viecHo = next[0]?.offset
    ? next.slice(0, 1)
    : next.filter((v) => !v.offset).slice(0, 2);
  const sap = holiday ? [...viecHo, holiday] : viecHo;
  return (
    <main className={s.home} inert={show}>
      <DoiNgay show={show} day={iso(today)} />
      <div className={show ? s.show : undefined}>
        <section className={s.hero}>
          <PhongCanh />
          <div className={s.intro}>
            <h1>
              {surname === "Lê Huy" ? (
                // Chữ viết tay riêng của dòng họ. Họ khác thì dùng phông bút lông.
                <Image
                  src="/giao-dien/trang-chu/ho-le-huy.webp"
                  alt="Họ Lê Huy"
                  width={1200}
                  height={355}
                  priority
                  unoptimized
                />
              ) : surname ? (
                `Họ ${surname}`
              ) : (
                config.siteName
              )}
            </h1>
            <div className={s.sen} aria-hidden="true" />
            <p>
              <Link className={s.dem} href="/dashboard/stats">
                {roots.length > 1 && roots.length + " chi, "}
                {groups.length} đời, {people.length} con cháu
              </Link>
              {root && (
                <>
                  <br />
                  từ cụ tổ {root.full_name}
                </>
              )}
            </p>
            <Link className="nut chinh" href="/dashboard/members">
              Xem cây gia phả &nbsp; →
            </Link>
            {!show && (
              <TimTen
                people={people.map((p) => ({
                  name:
                    p.full_name +
                    (roots.length > 1 && branches.get(p.id)
                      ? " · Chi " + branches.get(p.id)
                      : ""),
                  alias: p.other_names,
                  generation: levels.get(p.id)!,
                  url: profile(p),
                }))}
              />
            )}
          </div>
          <div className={s.strip}>
            <Link className={s.nay} href="/dashboard/events">
              <b>{today.getDate()}</b>
              <span>
                {today.toLocaleDateString("vi-VN", { weekday: "long" })}, tháng{" "}
                {today.getMonth() + 1} năm {today.getFullYear()}
                <em>{ngayAm(today).replace(" năm", " âm\u00a0lịch, năm")}</em>
              </span>
            </Link>
            {!!sap.length && (
              <ul>
                {sap.map((v, i) => (
                  <li key={i}>
                    <Viec v={v} />
                    <span>
                      <b>{countdown(v.offset).replace(/(\d) /, "$1\u00a0")}</b>
                      {v.offset > 0 && (
                        <>
                          <i>, </i>
                          <time>{solarText(v.date)}</time>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
