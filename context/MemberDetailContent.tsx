"use client";
import DeleteMemberButton from "@/components/DeleteMemberButton";
import { tinhTrang } from "@/utils/deceased";
import RelationshipManager from "@/components/RelationshipManager";
import Supplement from "@/components/pha-he/Supplement";
import Portrait from "@/components/chung/ChanDung";
import { age, lunar, lunarText, solarDeath } from "@/components/pha-he/dates";
import s from "@/components/pha-he/profile.module.css";
import {
  homNayVN,
  nextMemorial,
  solarText,
  countdown,
} from "@/utils/lich-viet/viec-ho";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { formatDisplayDate, getZodiacSign } from "@/utils/dateHelpers";
import type { Person, Relationship } from "@/types";
import {
  useMemo,
  useState,
  useEffect,
  type ComponentProps,
  type ReactNode,
} from "react";
import Link from "next/link";

function Branch({ count, up = false }: { count: number; up?: boolean }) {
  return (
    <div className={s.branch} data-up={up} aria-hidden>
      {[Math.min(3, count), Math.min(2, count)].map((columns, i) => (
        <svg
          key={i}
          viewBox="0 0 600 54"
          preserveAspectRatio="none"
          fill="currentColor"
        >
          {Array.from({ length: columns }, (_, j) => {
            const x = ((j + 0.5) * 600) / columns;
            return (
              <g key={j}>
                <path
                  d={`M297 1 C300 27 ${x} 12 ${x} 50 C${x + 3} 15 299 33 303 1Z`}
                />
                <path
                  transform={`translate(${x} 50)`}
                  d="M0 0Q-3 -12 -15 -12Q-11 -2 0 0M1 -3Q4 -17 16 -18Q13 -7 1 -3"
                />
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}
type Relative = { person: Person; label: string; note?: string | null };
function familyOf(
  p: Person,
  people: Map<string, Person>,
  rels: Relationship[],
  // "Con nuôi" chỉ người quản lý thấy; người xem thấy như các con khác.
  adoption: boolean,
) {
  const parents: Relative[] = [],
    partners: Relative[] = [],
    childrenList: Relative[] = [],
    inLaws: Relative[] = [];
  const childrenById = new Map<string, Person>();
  const counts = new Map<string, number>();
  function add(label: string) {
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  for (const r of rels) {
    const a = r.person_a === p.id;
    if (!a && r.person_b !== p.id) continue;
    const person = people.get(a ? r.person_b : r.person_a)!;
    const male = person.gender === "male",
      female = person.gender === "female";
    const item = { person, note: r.note };
    if (r.type === "marriage")
      partners.push({
        ...item,
        label: "",
      });
    else if (!a)
      parents.push({
        ...item,
        label:
          (male ? "Cha" : female ? "Mẹ" : "Cha mẹ") +
          (adoption && r.type === "adopted_child" ? " nuôi" : ""),
      });
    else {
      const label =
        adoption && r.type === "adopted_child"
          ? "Con nuôi"
          : male
            ? "Con trai"
            : female
              ? "Con gái"
              : "Con ruột";
      childrenList.push({ ...item, label });
      childrenById.set(person.id, person);
      add(label);
    }
  }
  for (const r of rels) {
    const child = childrenById.get(r.person_a);
    if (r.type === "marriage") {
      const q = child ?? childrenById.get(r.person_b);
      if (!q) continue;
      const person = people.get(child ? r.person_b : r.person_a)!;
      const label =
        person.gender === "male"
          ? "Con rể"
          : person.gender === "female"
            ? "Con dâu"
            : "Bạn đời";
      inLaws.push({ person, label: label + " · " + q.full_name, note: r.note });
      add(label);
    } else if (child)
      add(
        child.gender === "male"
          ? "Cháu nội"
          : child.gender === "female"
            ? "Cháu ngoại"
            : "Cháu",
      );
  }
  childrenList.sort(
    (a, b) =>
      (a.person.birth_order ?? Infinity) - (b.person.birth_order ?? Infinity) ||
      (a.person.birth_year ?? Infinity) - (b.person.birth_year ?? Infinity),
  );
  return {
    parents,
    partners,
    childrenList,
    inLaws,
    counts: Array.from(counts),
  };
}
export default function MemberDetailContent({
  person: p,
  privateData,
  isAdmin,
  canEdit = false,
  persons,
  relationships,
}: {
  person: Person;
  privateData: Record<string, unknown> | null;
  isAdmin: boolean;
  canEdit?: boolean;
  persons?: Person[];
  relationships?: Relationship[];
}) {
  const [tab, selectTab] = useState(0);
  const [expanded, expand] = useState(false);
  const [stats, setStats] = useState<
    | Parameters<
        NonNullable<ComponentProps<typeof RelationshipManager>["onStatsLoaded"]>
      >[0]
    | null
  >(null);
  const [editing, setEditing] = useState(false);
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setToday(homNayVN()), 0);
    return () => clearTimeout(timer);
  }, []);
  const memorial = useMemo(() => today && nextMemorial(p, today), [today, p]);
  const { connected, parent, family } = useMemo(() => {
    if (!persons || !relationships) return { connected: false };
    const map = new Map(persons.map((q) => [q.id, q]));
    const rels = normalizeFamilyRelationships(relationships, map);
    const connected = rels.some(
      (r) => r.person_a === p.id || r.person_b === p.id,
    );
    const family = familyOf(p, map, rels, canEdit);
    const parents = family.parents.map((item) => item.person);
    const parent = parents.find((q) => !q.is_in_law) ?? parents[0];
    return {
      connected,
      parent,
      family,
    };
  }, [p, persons, relationships, canEdit]);
  const status = tinhTrang(p, today?.getFullYear() ?? Infinity);
  const deceased = status === "mat";
  const birth = lunar(p.birth_year, p.birth_month, p.birth_day);
  const animal =
    birth?.year.split(" ").at(-1) ??
    (p.birth_year
      ? [
          "Thân",
          "Dậu",
          "Tuất",
          "Hợi",
          "Tý",
          "Sửu",
          "Dần",
          "Mão",
          "Thìn",
          "Tỵ",
          "Ngọ",
          "Mùi",
        ][p.birth_year % 12]
      : null);
  const years = status === "chua-ro" ? null : age(p, today);
  const death =
    p.death_day || p.death_month || p.death_year
      ? formatDisplayDate(p.death_year, p.death_month, p.death_day)
      : solarDeath(p);
  const am =
    p.death_lunar_day || p.death_lunar_month || p.death_lunar_year
      ? formatDisplayDate(
          p.death_lunar_year,
          p.death_lunar_month,
          p.death_lunar_day,
        )
      : lunarText(lunar(p.death_year, p.death_month, p.death_day));
  const facts = [
    p.gender === "male" ? "Nam" : p.gender === "female" ? "Nữ" : "",
    p.is_in_law &&
      (p.gender === "female" ? "Dâu" : p.gender === "male" ? "Rể" : "Bạn đời"),
    p.generation && "Đời " + p.generation,
    p.birth_order &&
      (p.birth_order === 1 ? "Con trưởng" : "Con thứ " + p.birth_order),
  ];
  const details = { ...p, ...(isAdmin ? privateData : null) };
  const note = canEdit
    ? String(details.note ?? "")
    : String(details.note ?? "")
        .replace(/(^|\s)Con nuôi\.?(?=\s|$)/gi, "")
        .trim();

  const counts =
    family?.counts ??
    (stats &&
      [
        [
          "Con ruột",
          stats.maleBiologicalChildren || stats.femaleBiologicalChildren
            ? 0
            : stats.biologicalChildren,
        ],
        ["Con trai", stats.maleBiologicalChildren],
        ["Con gái", stats.femaleBiologicalChildren],
        ["Con dâu", stats.daughterInLaw],
        ["Con rể", stats.sonInLaw],
        ["Cháu nội", stats.paternalGrandchildren],
        ["Cháu ngoại", stats.maternalGrandchildren],
      ].filter(([, value]) => value));
  function row(items: Relative[], connect?: "up" | "down") {
    if (!items.length) return null;
    return (
      <>
        {connect === "down" && <Branch count={items.length} />}
        <div className={s.row} data-cols={Math.min(items.length, 3)}>
          {items.map(({ person: q, label, note }, i) => {
            const current = q.id === p.id;
            const key = q.id + i;
            const body: ReactNode = (
              <>
                {label && <span>{label}</span>}
                <strong
                  data-partner={!current && !label ? q.gender : undefined}
                >
                  {q.full_name}
                </strong>
                {!current && q.birth_year && <span>{q.birth_year}</span>}
                {note && <span>{note}</span>}
              </>
            );
            return current ? (
              <div key={key} aria-current="true">
                {body}
              </div>
            ) : (
              <Link key={key} href={"/dashboard/members/" + q.id}>
                {body}
              </Link>
            );
          })}
        </div>
        {connect === "up" && <Branch count={items.length} up />}
      </>
    );
  }
  return (
    <article className={s.profile}>
      <section className={s.hero} data-dead={deceased}>
        <div className={s.scene}>
          <Portrait person={p} />
        </div>
        <div className={s.bio}>
          <h1>{p.full_name}</h1>
          {parent && (
            <p>
              Con{" "}
              {parent.gender === "male"
                ? "ông "
                : parent.gender === "female"
                  ? "bà "
                  : ""}
              {parent.full_name}
            </p>
          )}
          {!!counts?.length && (
            <p className="mt-2 font-medium">
              {counts
                .map(([label, n]) => n + " " + String(label).toLowerCase())
                .join(" · ")}
            </p>
          )}
          {p.other_names && <p>Tên khác · {p.other_names}</p>}
          <hr />
          <p>{facts.filter(Boolean).join(" · ")}</p>
          {(p.birth_year || p.birth_month || p.birth_day) && (
            <p>
              Sinh {formatDisplayDate(p.birth_year, p.birth_month, p.birth_day)}
            </p>
          )}
          {deceased && <p>{death ? "Mất " + death : "Đã mất"}</p>}
          {deceased && am && <p>Ngày mất âm lịch · {am}</p>}
          {years != null && years >= 0 && (
            <b>
              {deceased ? (years >= 60 ? "Hưởng thọ " : "Hưởng dương ") : ""}
              {years} tuổi
            </b>
          )}
          <div className={s.actions}>
            <Link
              className={s.back}
              href={
                "/dashboard/members?view=hall&" +
                (connected ? "id=" : "rootId=") +
                encodeURIComponent(p.id)
              }
            >
              Xem trên cây
            </Link>
          </div>
        </div>
      </section>
      <div className={s.leaf}>
        <div className={s.tabs} role="group" aria-label="Mục hồ sơ">
          {["Gia đình", "Thông tin thêm"].map((label, i) => (
            <button
              key={label}
              aria-pressed={tab === i}
              onClick={() => selectTab(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <section hidden={tab !== 0} className={s.block}>
          <h2 className="sr-only">Gia đình</h2>

          {canEdit && (
            <div className={s.manage}>
              <Link href={`/dashboard/members/${p.id}/edit`}>Sửa hồ sơ</Link>
              <button
                aria-expanded={editing}
                onClick={() => setEditing(!editing)}
              >
                {editing ? "Xem gia đình" : "Sửa quan hệ"}
              </button>
            </div>
          )}
          {canEdit && editing ? (
            <div className={s.family}>
              <RelationshipManager
                person={p}
                isAdmin={isAdmin}
                canEdit={canEdit}
                onStatsLoaded={family ? undefined : setStats}
              />
            </div>
          ) : family ? (
            <div className={s.tree}>
              {family.parents.length > 0 && row(family.parents, "up")}
              {row([{ person: p, label: "" }, ...family.partners])}
              {row(family.childrenList, "down")}
              {!connected && <p>Chưa ghi quan hệ gia đình.</p>}
              {family.inLaws.length > 0 && (
                <div className={s.extra}>{row(family.inLaws)}</div>
              )}
            </div>
          ) : (
            <div className={s.family}>
              <RelationshipManager
                person={p}
                isAdmin={isAdmin}
                canEdit={false}
                onStatsLoaded={setStats}
              />
            </div>
          )}
        </section>
        <section hidden={tab !== 1} className={s.block}>
          <h2 className="sr-only">Thông tin thêm</h2>{" "}
          {memorial && deceased && (
            <section className={s.memorial}>
              <h2>Ngày giỗ sắp tới</h2>
              {solarText(memorial.date)} · {countdown(memorial.offset)}
            </section>
          )}
          <p>
            {[
              birth && "Ngày sinh âm lịch " + lunarText(birth),
              animal && "Tuổi " + animal,
              getZodiacSign(p.birth_day, p.birth_month),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="whitespace-pre-wrap my-4">
            {note ? (expanded ? note : note.slice(0, 300)) : "Chưa có ghi chú."}
          </p>
          {note.length > 300 && (
            <button
              className="nut"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded ? "Thu gọn" : "Xem thêm"}
            </button>
          )}
          {isAdmin ? (
            <dl>
              {(
                [
                  ["Số điện thoại", "phone_number"],
                  ["Nghề nghiệp", "occupation"],
                  ["Nơi ở", "current_residence"],
                ] as const
              ).map(([label, key]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{String(details[key] || "Chưa cập nhật")}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p>
              Chỉ quản trị viên xem được số điện thoại, nghề nghiệp và nơi ở.
            </p>
          )}
          <Supplement key={p.id} person={p} />
          {canEdit && (
            <div className="mt-6 border-t border-(--border) pt-4">
              <p className="mb-2 text-base">
                Chỉ xoá được khi hồ sơ không còn liên kết gia đình.
              </p>
              <DeleteMemberButton
                memberId={p.id}
                memberName={p.full_name}
                className="sm:w-fit"
              />
            </div>
          )}
        </section>
      </div>
    </article>
  );
}
