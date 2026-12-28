"use client";

import PersonCard from "@/components/PersonCard";
import { Person, Relationship } from "@/types";

import { plain, layout, parentIds } from "./pha-he/layout";
import BoLoc from "./pha-he/BoLoc";
import { loai, ten, type Loai } from "./pha-he/loc";

import {
  memo,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { getLineageBranch } from "@/utils/lineage";

import { useSearchParams } from "next/navigation";
import s from "./danh-sach/ds.module.css";

const batch = 48;
const emptyRelationships: Relationship[] = [];

function MoreRows({ more }: { more: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) more();
      },
      { root: button.current?.parentElement, rootMargin: "800px" },
    );
    observer.observe(button.current!);
    return () => observer.disconnect();
  }, [more]);
  return (
    <button className="nut mt-4" ref={button} onClick={more}>
      Xem thêm
    </button>
  );
}

export default function MemberList({
  initialPersons: source,
  relationships = emptyRelationships,
}: {
  initialPersons: Person[];
  relationships?: Relationship[];
  canEdit?: boolean;
}) {
  const params = useSearchParams();
  const max = useMemo(
    () => Math.max(1, ...source.map((p) => p.generation ?? 0)),
    [source],
  );
  const requested = params.get("doi");
  const [searchTerm, setSearchTerm] = useState("");
  const term = useDeferredValue(plain(searchTerm));
  const initialPersons = useMemo(() => {
    const ids = new Set(source.map((p) => p.id));
    const { nodes } = layout(
      source,
      relationships.filter((r) => ids.has(r.person_a) && ids.has(r.person_b)),
      null,
    );
    const recorded = parentIds(relationships);
    const seen = new Set<string>();
    function row(
      person: Person,
      home: Person,
      parents: Person[],
      chi: number | null,
    ) {
      seen.add(person.id);
      return {
        person,
        home,
        parents,
        branch: getLineageBranch(person) ?? chi,
        name: plain(person.full_name + " " + (person.other_names ?? "")),
      };
    }
    const rows = nodes.flatMap((g) => {
      const home = g.people[0];
      const parents = g.parent?.people.filter((p) =>
        recorded.get(home.id)?.has(p.id),
      ) ?? [];
      return g.people.map((p) => row(p, home, parents, g.branch || null));
    });
    for (const p of source) if (!seen.has(p.id)) rows.push(row(p, p, [], null));
    return rows;
  }, [source, relationships]);
  const branches = useMemo(
    () =>
      [...new Set(initialPersons.map((p) => p.branch))]
        .filter((n): n is number => !!n)
        .sort((a, b) => a - b),
    [initialPersons],
  );
  const target = useMemo(() => {
    const id = params.get("id");
    const root = params.get("rootId");
    if (!id && !root) return;
    return (
      initialPersons.find((r) => r.person.id === id) ??
      initialPersons.find((r) => r.person.id === root)
    );
  }, [params, initialPersons]);
  const id = target?.person.id ?? null;
  const generation = target
    ? Number(target.person.generation ?? 0)
    : requested && /^\d+$/.test(requested) && Number(requested) <= max
      ? Number(requested)
      : 1;
  const requestedBranch = branches.find((n) => String(n) === params.get("chi"));
  const branch =
    requestedBranch && target ? (target.branch ?? undefined) : requestedBranch;
  const types = useMemo(() => {
    const co = new Set(source.map(loai));
    return (Object.keys(ten) as Loai[]).filter((t) => co.has(t));
  }, [source]);
  const hien = params.get("hien");
  const selected = useMemo(
    () => {
      const active = types.filter((t) => hien?.split(",").includes(t));
      return new Set(active.length === types.length ? [] : active);
    },
    [types, hien],
  );
  function choose(key: "chi" | "doi", value: string) {
    const url = new URL(location.href);
    for (const name of ["id", "rootId", "mo"]) url.searchParams.delete(name);
    url.searchParams.set("doi", String(generation));
    url.searchParams.set(key, value);
    history.pushState(null, "", url);
    setSearchTerm("");
  }
  // Tìm tên thì tìm trong cả họ, không bị bộ lọc che mất người.
  const rows = useMemo(
    () =>
      initialPersons
        .filter(({ person, name, branch: chi }) => {
          if (term) return name.includes(term);
          const type = loai(person);
          return (
            (!branch || chi === branch) &&
            (!generation || person.generation === generation) &&
            (!selected.size || !type || selected.has(type) || person.id === id)
          );
        })
        .sort(
          (a, b) =>
            (a.person.generation ?? Infinity) -
            (b.person.generation ?? Infinity),
        ),
    [initialPersons, term, generation, branch, selected, id],
  );
  return (
    <>
      <div className={s.thanh}>
        <BoLoc
          mot
          branch={branch}
          branches={branches}
          depth={generation}
          max={max}
          types={types}
          selected={selected}
          onTypeChange={() => setSearchTerm("")}
          navigate={(n) => choose("chi", String(n))}
          level={(n) => choose("doi", String(n))}
        />
        <input
          className={"o-nhap " + s.tim}
          type="search"
          aria-label="Tìm tên trong cả họ"
          placeholder="Tìm tên"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <p role="status">
          {rows.length ? rows.length + " người" : "Không tìm thấy ai."}
        </p>
      </div>
      <Results
        key={JSON.stringify([term, branch, generation, hien, id])}
        target={term ? null : id}
        rows={rows}
        search={!!term}
      />
    </>
  );
}
type Row = {
  person: Person;
  home: Person;
  parents: Person[];
  branch: number | null;
};
function group(rows: Row[], key: (r: Row) => string) {
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const id = key(row);
    const list = groups.get(id);
    if (list) list.push(row);
    else groups.set(id, [row]);
  }
  return [...groups.values()];
}

const Results = memo(function Results({
  rows,
  search,
  target,
}: {
  target: string | null;
  rows: Row[];
  search: boolean;
}) {
  const [limit, setLimit] = useState(() =>
    target
      ? Math.max(batch, rows.findIndex((r) => r.person.id === target) + 1)
      : batch,
  );
  const visible = rows.slice(0, limit);
  function card(family: Row[]) {
    const first = family[0].person;
    return (
      <div
        key={first.id}
        className={s.the}
        data-cu={first.generation === 1}
        data-le={family.length === 1}
      >
        {family.map(({ person: p, home, branch }) => {
          const chi = branch ? "Chi " + branch : "";
          const info = search
            ? chi
            : p !== home
              ? ""
              : p.generation === 1
                ? chi
                : p.birth_order === 1
                  ? "Con trưởng"
                  : p.birth_order
                    ? "Con thứ " + p.birth_order
                    : "";
          return (
            <PersonCard key={p.id} person={p} info={info} selected={p.id === target} />
          );
        })}
      </div>
    );
  }
  const parentKey = (r: Row) => JSON.stringify(r.parents.map((p) => p.id));
  return (
    <div className={s.cuon}>
      {group(visible, (r) => String(r.person.generation)).map((level) => {
        const doi = level[0].person.generation;
        return (
          <section key={String(doi)}>
            {!!doi && <h2>Đời {doi}</h2>}
            <div className={s.dan}>
              {group(level, parentKey).map((siblings) => {
                const parents = siblings[0].parents;
                return (
                  <div className={s.nhom} key={parentKey(siblings[0])}>
                    {!!parents.length && (
                      <p>
                        {siblings.every((r) => r.person !== r.home)
                          ? siblings.every((r) => r.person.gender === "female")
                            ? "Con dâu"
                            : siblings.every((r) => r.person.gender === "male")
                              ? "Con rể"
                              : "Dâu rể"
                          : "Con"}{" "}
                        {parents
                          .map(
                            (p) =>
                              (p.gender === "male"
                                ? "ông "
                                : p.gender === "female"
                                  ? "bà "
                                  : "") + p.full_name,
                          )
                          .join(", ")}
                      </p>
                    )}
                    <div className={s.nha}>
                      {group(siblings, (r) => r.home.id).map(card)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {limit < rows.length && (
        <MoreRows more={() => setLimit((n) => n + batch)} />
      )}
    </div>
  );
});
