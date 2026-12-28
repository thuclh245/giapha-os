import { giaPha, viecHo } from "@/utils/gia-pha";
import { forest } from "../pha-he/layout";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { getLineageBranch } from "@/utils/lineage";

import { withMemorial, homNayVN } from "@/utils/lich-viet/viec-ho";
import { iso } from "./ngay";
import type { Person, Relationship } from "@/types";
import type { CustomEventRecord } from "@/utils/eventHelpers";

export interface DuLieu {
  persons: Person[];
  customEvents: CustomEventRecord[];
  today: string;
  relationships?: Relationship[];
  branches?: Record<string, number>;
}

export function withoutPrivateFields(person: Person): Person {
  const copy = { ...person };
  delete copy.phone_number;
  delete copy.occupation;
  delete copy.current_residence;
  return copy;
}

export async function duLieuLich(withBranches = false): Promise<DuLieu> {
  const [tree, events] = await Promise.all([giaPha(), viecHo()]);
  const today = homNayVN();
  const persons = tree.persons.map((row) => {
    const p = withoutPrivateFields(row);
    return withMemorial(p);
  });
  const branches: Record<string, number> = {};
  let relationships: Relationship[] = [];
  if (withBranches) {
    const map = new Map(persons.map((p) => [p.id, p]));
    relationships = normalizeFamilyRelationships(
      // Lịch không cần biết con nuôi.
      tree.relationships,
      map,
    );
    const { owner } = forest(persons, relationships, null);
    for (const p of persons) {
      const branch = getLineageBranch(p) ?? owner.get(p.id)?.branch;
      if (branch) branches[p.id] = branch;
    }
  }
  return {
    relationships,
    branches,
    persons: tree.active ? persons.map((p) => ({ ...p, note: null })) : persons,
    customEvents: events,
    today: iso(today),
  };
}
