"use client";

import { computeKinship, type KinshipResult } from "@/utils/kinshipHelpers";
import styles from "./xung-ho/kinship.module.css";
import HopThoai from "./chung/HopThoai";
import Portrait from "./chung/ChanDung";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useUser } from "./UserProvider";
import { useEffect, useMemo, useRef, useState } from "react";
interface PersonNode {
  id: string;
  full_name: string;
  gender: "male" | "female" | "other";
  birth_year: number | null;
  birth_order: number | null;
  generation: number | null;
  is_in_law: boolean;
  is_deceased: boolean;
  avatar_url?: string | null;
}

interface RelEdge {
  type: string;
  person_a: string;
  person_b: string;
}

interface Props {
  persons: PersonNode[];
  relationships: RelEdge[];
}

function defaultPair(persons: PersonNode[], relationships: RelEdge[]) {
  const living = persons.filter((p) => !p.is_deceased);
  const parents = new Map<string, string[]>();
  for (const { type, person_a, person_b } of relationships) {
    if (type !== "biological_child") continue;
    const ids = parents.get(person_b) ?? [];
    ids.push(person_a);
    parents.set(person_b, ids);
  }

  // Hai người cùng tổ tiên có thể ở hai nhánh khác nhau.
  const first = new Map<string, { person: PersonNode; depth: number }>();
  for (const person of living) {
    const seen = new Set<string>();
    const queue = [{ id: person.id, depth: 0 }];
    for (const { id, depth } of queue) {
      if (seen.has(id)) continue;
      seen.add(id);
      const other = first.get(id);
      if (!other) first.set(id, { person, depth });
      else if (
        person.generation != null && other.person.generation != null
          ? person.generation !== other.person.generation
          : depth !== other.depth
      ) {
        return [other.person, person];
      }
      for (const parent of parents.get(id) ?? []) {
        queue.push({ id: parent, depth: depth + 1 });
      }
    }
  }
  return living.length >= 2 ? living : persons;
}

function short(p: PersonNode) {
  return p.full_name.trim().split(/\s+/).at(-1) || "Người này";
}
function info(p: PersonNode) {
  return (
    <>
      <Portrait key={p.id} person={p} />
      <span>
        <span className={styles.name}>{p.full_name || "Người này"}</span>
        <span className={styles.meta}>
          {[
            p.gender === "male" ? "Nam" : p.gender === "female" ? "Nữ" : "",
            p.generation != null && "Đời " + p.generation,
            p.birth_year,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
    </>
  );
}
function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d")
    .trim();
}
function Picker({
  label,
  person,
  others,
  select,
}: {
  label: string;
  person: PersonNode;
  others: PersonNode[];
  select: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const term = normalize(query);
  const matches = !open
    ? []
    : others.filter((p) =>
        normalize(p.full_name + " " + (p.birth_year ?? "")).includes(term),
      );
  return (
    <>
      <button
        className={styles.pick}
        aria-label={label + ", đang là " + person.full_name}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          setQuery("");
        }}
      >
        {info(person)}
        <span className={styles.change}>Đổi người</span>
      </button>
      {open && (
        <HopThoai ten={label} dong={() => setOpen(false)}>
          <div
            className={styles.chon}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              const target = e.target as HTMLElement;
              if (target === input.current && e.key === "Enter") {
                e.preventDefault();
                list.current?.querySelector("button")?.click();
                return;
              }
              if (
                !["ArrowDown", "ArrowUp"].includes(e.key) ||
                (target !== input.current && !list.current?.contains(target))
              )
                return;
              e.preventDefault();
              const down = e.key === "ArrowDown";
              const next =
                target === input.current
                  ? down
                    ? list.current?.firstElementChild
                    : list.current?.lastElementChild
                  : down
                    ? target.nextElementSibling
                    : target.previousElementSibling;
              (next instanceof HTMLButtonElement
                ? next
                : input.current
              )?.focus();
            }}
          >
            <input
              type="search"
              ref={input}
              autoFocus
              className="o-nhap"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                list.current?.scrollTo(0, 0);
              }}
              placeholder="Tìm theo tên hoặc năm sinh"
              aria-label="Tìm theo tên hoặc năm sinh"
            />
            <div className={styles.list} ref={list}>
              {matches.map((p) => (
                <button
                  className={styles.member}
                  key={p.id}
                  onClick={() => {
                    select(p.id);
                    setOpen(false);
                  }}
                >
                  {info(p)}
                </button>
              ))}
              {!matches.length && "Không tìm thấy người phù hợp."}
            </div>
          </div>
        </HopThoai>
      )}
    </>
  );
}

function Chart({
  persons,
  relationships,
  a,
  b,
  result,
}: Props & {
  a: PersonNode;
  b: PersonNode;
  result: KinshipResult;
}) {
  const byId = new Map(persons.map((p) => [p.id, p]));
  function member(id: string) {
    const p = byId.get(id);
    return (
      p && (
        <div className={styles.member} key={id}>
          <Portrait person={p} />
          <span className={styles.name}>{p.full_name}</span>
        </div>
      )
    );
  }
  if (result.route) {
    return (
      <div className={styles.branches}>
        <div className={styles.branch}>
          {result.route.map(({ id, relation }) => (
            <div
              key={id}
              className={relation ? styles.row : "flex justify-center"}
            >
              {relation && <span className="w-full">{relation}</span>}
              {member(id)}
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (!result.chart) return null;
  const { roots, left, right } = result.chart;
  const split = left.length > 0 && right.length > 0;
  const top = [...roots];
  // Giữ cả cha và mẹ khi hai nhánh cùng xuất phát từ một cặp.
  if (split && roots.length === 1) {
    const parents = (id: string) =>
      relationships
        .filter(
          (r) =>
            r.person_b === id &&
            (r.type === "biological_child" || r.type === "adopted_child"),
        )
        .map((r) => r.person_a);
    const other = parents(right[0]);
    for (const id of parents(left[0])) {
      if (
        !top.includes(id) &&
        other.includes(id) &&
        relationships.some(
          (r) =>
            r.type === "marriage" &&
            ((r.person_a === roots[0] && r.person_b === id) ||
              (r.person_b === roots[0] && r.person_a === id)),
        )
      )
        top.push(id);
    }
  }
  // Khi tính qua hôn nhân, người được chọn đứng cạnh vợ hoặc chồng.
  function partner(path: string[], person: PersonNode) {
    return path.at(-1) !== person.id && !top.includes(person.id)
      ? person.id
      : null;
  }
  const partnerA = partner(left, a);
  const partnerB = partner(right, b);
  if (!left.length && partnerA) top.push(partnerA);
  if (!right.length && partnerB) top.push(partnerB);
  function branch(path: string[], spouse: string | null) {
    if (!path.length) return null;
    return (
      <div className={styles.branch}>
        {path.map((id, i) => (
          <div className={styles.row} key={id}>
            {member(id)}
            {i === path.length - 1 && spouse && member(spouse)}
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      {split && (
        <h3>
          {roots.length
            ? "Tổ tiên chung gần nhất"
            : "Tổ chung theo quy ước của dòng họ"}
        </h3>
      )}
      <div className={styles.row + " " + (split ? styles.fork : "")}>
        {top.map(member)}
      </div>
      <div className={styles.branches}>
        {branch(left, partnerA)}
        {branch(right, partnerB)}
      </div>
    </>
  );
}
/** Người, là ai, nơi khác gọi là gì. */
const BANG = [
  ["Bố", "Cha của mình", "ba, tía, thầy, bọ"],
  ["Mẹ", "Mẹ của mình", "má, mạ, u, bu, bầm"],
  ["Ông, bà", "Cha mẹ của bố hoặc mẹ", "ôn, mệ"],
  ["Cụ, kỵ", "Từ ba đời trên trở lên", "cố, sơ"],
  ["Bác", "Anh, chị của bố hoặc mẹ và vợ, chồng của bác", ""],
  ["Chú", "Em trai của bố", ""],
  ["Thím", "Vợ của chú", "mự"],
  ["Cô", "Em gái của bố", "o"],
  ["Cậu", "Em trai của mẹ", ""],
  ["Mợ", "Vợ của cậu", ""],
  ["Dì", "Em gái của mẹ", ""],
  ["Dượng", "Chồng của cô hoặc dì", ""],
  ["Anh trai", "Con trai cùng cha hoặc mẹ, sinh trước mình", "eng, anh hai"],
  ["Chị gái", "Con gái cùng cha hoặc mẹ, sinh trước mình", "chị hai"],
  ["Em", "Con cùng cha hoặc mẹ, sinh sau mình", "mi, út"],
  ["Anh, chị, em họ", "Cùng đời, khác nhánh, theo thứ bậc của bố mẹ", ""],
  ["Con, cháu, chắt, chút", "Các đời dưới, lần lượt", ""],
  ["Thông gia", "Cha mẹ hai bên của đôi vợ chồng", "sui gia"],
] as const;

// ── Main component ────────────────────────────────────────────────────────────
export default function KinshipFinder({ persons, relationships }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const p1Id = searchParams.get("p1");
  const p2Id = searchParams.get("p2");

  useEffect(() => {
    if (!p1Id && !p2Id) {
      try {
        const savedP1 = localStorage.getItem("kinship_p1");
        const savedP2 = localStorage.getItem("kinship_p2");
        if (savedP1 || savedP2) {
          const params = new URLSearchParams(searchParams.toString());
          if (savedP1) params.set("p1", savedP1);
          if (savedP2) params.set("p2", savedP2);
          router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        }
      } catch (e) {
        console.warn("Failed to read from localStorage:", e);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (!p1Id && !p2Id) return;
      if (p1Id) localStorage.setItem("kinship_p1", p1Id);
      else localStorage.removeItem("kinship_p1");

      if (p2Id) localStorage.setItem("kinship_p2", p2Id);
      else localStorage.removeItem("kinship_p2");
    } catch (e) {
      console.warn("Failed to write to localStorage:", e);
    }
  }, [p1Id, p2Id]);

  const { profile } = useUser();
  const defaults = useMemo(
    () => (p1Id || p2Id ? persons : defaultPair(persons, relationships)),
    [persons, relationships, p1Id, p2Id],
  );
  const personA =
    persons.find((p) => p.id === (p1Id || (!p2Id && profile?.person_id))) ??
    defaults.find((p) => p.id !== p2Id);
  const personB =
    persons.find((p) => p.id === p2Id && p !== personA) ??
    defaults.find((p) => p !== personA);
  const [mo, setMo] = useState<"so-do" | "bang" | null>(null);
  const updateUrl = (p1Id: string | null, p2Id: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (p1Id) params.set("p1", p1Id);
    else params.delete("p1");
    if (p2Id) params.set("p2", p2Id);
    else params.delete("p2");

    const newUrl = `${pathname}?${params.toString()}`;
    router.replace(newUrl, { scroll: false });
  };

  const result = useMemo(() => {
    if (!personA || !personB) return null;
    return computeKinship(personA, personB, persons, relationships);
  }, [personA, personB, persons, relationships]);

  const name = (p: PersonNode) =>
    personA && personB && short(personA) === short(personB)
      ? p.full_name
      : short(p);
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        <h1>Xưng hô</h1>
        <p>Chọn hai người để xem cách gọi nhau.</p>
      </section>
      {personA && personB && result ? (
        <>
          <section className={styles.pair}>
            <Picker
              label="Chọn người thứ nhất"
              person={personA}
              others={persons.filter((p) => p !== personB)}
              select={(id) => updateUrl(id, personB.id)}
            />
            <div className={styles.answer}>
              <div role="status">
                {result.distance < 0 ? (
                  <h2>{result.description}</h2>
                ) : (
                  <>
                    <h2>
                      {name(personA)} gọi {name(personB)} là{" "}
                      <b>{result.aCallsB}</b>
                    </h2>
                    <p>
                      <strong>{name(personB)}</strong> gọi{" "}
                      <strong>{name(personA)}</strong> là{" "}
                      <b>{result.bCallsA}</b>
                    </p>
                  </>
                )}
              </div>
              <div className={styles.tools}>
                {(result.chart || result.route) && (
                  <button
                    className="nut chinh"
                    aria-haspopup="dialog"
                    onClick={() => setMo("so-do")}
                  >
                    Sơ đồ quan hệ
                  </button>
                )}
                <button
                  className="nut"
                  aria-haspopup="dialog"
                  onClick={() => setMo("bang")}
                >
                  Bảng xưng hô
                </button>
              </div>
            </div>
            <Picker
              label="Chọn người thứ hai"
              person={personB}
              others={persons.filter((p) => p !== personA)}
              select={(id) => updateUrl(personA.id, id)}
            />
          </section>
        </>
      ) : (
        <p className="p-8">
          Cần có hai người trong gia phả để xem cách xưng hô.
        </p>
      )}
      {mo === "so-do" && result && personA && personB && (
        <HopThoai ten="Sơ đồ quan hệ" dong={() => setMo(null)} rong="58rem">
          <section className={styles.path}>
            <Chart
              persons={persons}
              relationships={relationships}
              a={personA}
              b={personB}
              result={result}
            />
            <div className="mt-4">
              {result.pathLabels.map((label, i) => (
                <p key={i}>{label}</p>
              ))}
            </div>
            {(result.aCallsB.includes("/") ||
              result.bCallsA.includes("/") ||
              result.aCallsB.includes("họ hàng")) && (
              <p>
                Cách gọi còn tùy giới tính, thứ tự sinh và bên nội hay ngoại.
              </p>
            )}
          </section>
        </HopThoai>
      )}
      {mo === "bang" && (
        <HopThoai ten="Bảng xưng hô" dong={() => setMo(null)} rong="48rem">
          <table className={"bang-lua " + styles.bang}>
            <thead>
              <tr>
                <th>Gọi là</th>
                <th>Người đó là</th>
                <th>Nơi khác gọi</th>
              </tr>
            </thead>
            <tbody>
              {BANG.map(([goi, la, khac]) => (
                <tr key={goi}>
                  <td>{goi}</td>
                  <td>{la}</td>
                  <td>{khac}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </HopThoai>
      )}
    </div>
  );
}
