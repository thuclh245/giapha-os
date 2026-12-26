"use client";

import { useMemberListView } from "@/context/MemberListContext";
import MemberList from "@/components/MemberList";
import Hall from "./pha-he/Hall";
import ViewToggle from "./ViewToggle";
import s from "./pha-he/tree.module.css";
import { Person, Relationship } from "@/types";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { useMemo } from "react";
import { classifyFamily } from "./pha-he/layout";

interface MembersViewsProps {
  siteName: string;
  persons: Person[];
  relationships: Relationship[];
  canEdit?: boolean;
}

export default function MembersViews({
  persons,
  relationships,
  canEdit = false,
}: MembersViewsProps) {
  const { view } = useMemberListView();
  const familyRelationships = useMemo(
    () =>
      normalizeFamilyRelationships(
        relationships,
        new Map(persons.map((p) => [p.id, p])),
      ),
    [persons, relationships],
  );
  const family = useMemo(
    () => classifyFamily(persons, familyRelationships),
    [persons, familyRelationships],
  );
  return (
    <main className={s.page}>
      {view !== "list" ? (
        <Hall
          persons={family}
          relationships={familyRelationships}
          canEdit={canEdit}
        />
      ) : (
        <>
          <div className={s.directory}>
            <MemberList
              initialPersons={family}
              relationships={familyRelationships}
              canEdit={canEdit}
            />
          </div>
          <ViewToggle canEdit={canEdit} />
        </>
      )}
    </main>
  );
}
