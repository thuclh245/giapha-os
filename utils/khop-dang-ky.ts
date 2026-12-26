import type { AdminUserData, Person, Relationship } from "@/types";

export function giaDinh(id: string, people: Person[], links: Relationship[]) {
  const parents = new Set<string>(),
    partners = new Set<string>();
  for (const { person_a: a, person_b: b, type } of links) {
    if (type === "marriage") {
      if (a === id || b === id) partners.add(a === id ? b : a);
    } else if (b === id) parents.add(a);
  }
  return {
    parents: people.filter((p) => parents.has(p.id)),
    partners: people.filter((p) => partners.has(p.id)),
  };
}

function ten(text: string, loose: boolean) {
  const name = text.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");
  return loose
    ? name.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    : name;
}

export function khopDangKy(
  d: Pick<AdminUserData, "ho_ten" | "ten_lien_quan" | "vai">,
  people: Person[],
  links: Relationship[],
) {
  function find(loose: boolean) {
    const name = ten(d.ho_ten ?? "", loose),
      relative = ten(d.ten_lien_quan ?? "", loose);
    const child = d.vai === "con";
    const relatives = people.filter(
      (p) =>
        (!child || p.gender === "male") && ten(p.full_name, loose) === relative,
    );
    const ids = new Set(relatives.map((p) => p.id));
    const matches = people.filter((p) => {
      if (ten(p.full_name, loose) !== name) return false;
      const family = giaDinh(p.id, people, links);
      return (child ? family.parents : family.partners).some((q) =>
        ids.has(q.id),
      );
    });
    return { matches, relatives, loose };
  }
  const exact = find(false);
  if (exact.matches.length) return exact;
  const near = find(true);
  return near.matches.length || !exact.relatives.length ? near : exact;
}
