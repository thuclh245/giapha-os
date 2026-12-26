"use client";

import {
  MemberListContext,
  useMemberListView,
} from "@/context/MemberListContext";
import { Person, RelationshipType } from "@/types";
import { formatDisplayDate } from "@/utils/dateHelpers";
import { useXacNhan } from "./chung/HopThoai";
import { createClient } from "@/utils/supabase/client";
import { Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useContext, useEffect, useState } from "react";
import ChanDung from "./chung/ChanDung";

interface RelationshipManagerProps {
  person: Person;
  isAdmin: boolean;
  canEdit?: boolean;
  onStatsLoaded?: (stats: {
    biologicalChildren: number;
    maleBiologicalChildren: number;
    femaleBiologicalChildren: number;
    paternalGrandchildren: number;
    maternalGrandchildren: number;
    sonInLaw: number;
    daughterInLaw: number;
  }) => void;
}

interface EnrichedRelationship {
  id: string;
  type: RelationshipType;
  direction: "parent" | "child" | "spouse" | "child_in_law";
  targetPerson: Person;
  note: string | null;
}

export default function RelationshipManager({
  person,
  isAdmin,
  canEdit = false,
  onStatsLoaded,
}: RelationshipManagerProps) {
  const [hoi, hop] = useXacNhan();
  const supabase = createClient();
  const memberListContext = useContext(MemberListContext);
  const { setMemberModalId } = useMemberListView();
  const router = useRouter();

  const personId = person.id;
  const personGender = person.gender;

  // If inside DashboardProvider → open modal; otherwise → navigate to full page
  const handlePersonClick = (id: string) => {
    if (memberListContext !== undefined) {
      setMemberModalId(id);
    } else {
      router.push(`/dashboard/members/${id}`);
    }
  };

  const [relationships, setRelationships] = useState<EnrichedRelationship[]>(
    [],
  );
  const [loading, setLoading] = useState(true);

  // Add Relationship State
  const [isAdding, setIsAdding] = useState(false);
  const [newRelType, setNewRelType] =
    useState<RelationshipType>("biological_child");
  const [newRelDirection, setNewRelDirection] = useState<
    "parent" | "child" | "spouse"
  >("parent");
  const [newRelNote, setNewRelNote] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<Person[]>([]);
  const [recentMembers, setRecentMembers] = useState<Person[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Bulk Add State
  const [isAddingBulk, setIsAddingBulk] = useState(false);
  const [selectedSpouseId, setSelectedSpouseId] = useState<string>("");
  const [bulkChildren, setBulkChildren] = useState<
    {
      name: string;
      gender: "male" | "female" | "other";
      birthYear: string;
      birthOrder: string;
      isProcessing: boolean;
      savedId?: string;
      missingParents?: string[];
    }[]
  >([
    {
      name: "",
      gender: "male",
      birthYear: "",
      birthOrder: "1",
      isProcessing: false,
    },
  ]);

  // Quick Add Spouse State
  const [isAddingSpouse, setIsAddingSpouse] = useState(false);
  const [newSpouseName, setNewSpouseName] = useState("");
  const [newSpouseBirthYear, setNewSpouseBirthYear] = useState("");
  const [newSpouseNote, setNewSpouseNote] = useState("");

  // Fetch relationships
  const fetchRelationships = useCallback(async () => {
    try {
      // Get all relationships where this person involved
      // This is a bit complex because we need to check both a and b columns
      const { data: relsA, error: errA } = await supabase
        .from("relationships")
        .select(`*, target:persons!person_b(*)`) // if I am A, target is B
        .eq("person_a", personId);

      const { data: relsB, error: errB } = await supabase
        .from("relationships")
        .select(`*, target:persons!person_a(*)`) // if I am B, target is A
        .eq("person_b", personId);

      if (errA || errB) throw errA || errB;

      const formattedRels: EnrichedRelationship[] = [];

      // Process Rels where I am Person A
      relsA?.forEach((r) => {
        let direction: "parent" | "child" | "spouse" = "spouse";
        if (r.type === "marriage") direction = "spouse";
        else if (r.type === "biological_child" || r.type === "adopted_child")
          direction = "child"; // I am A (Parent), B is Child

        formattedRels.push({
          id: r.id,
          type: r.type,
          direction,
          targetPerson: r.target,
          note: r.note,
        });
      });

      // Process Rels where I am Person B
      relsB?.forEach((r) => {
        let direction: "parent" | "child" | "spouse" = "spouse";
        if (r.type === "marriage") direction = "spouse";
        else if (r.type === "biological_child" || r.type === "adopted_child")
          direction = "parent"; // I am B (Child), A is Parent

        formattedRels.push({
          id: r.id,
          type: r.type,
          direction,
          targetPerson: r.target,
          note: r.note,
        });
      });

      // Fetch in-laws (spouses of children)
      const childrenIds = formattedRels
        .filter((r) => r.direction === "child")
        .map((r) => r.targetPerson.id);

      if (childrenIds.length > 0) {
        const { data: childrenMarriages } = await supabase
          .from("relationships")
          .select(
            `*, person_a_data:persons!person_a(*), person_b_data:persons!person_b(*)`,
          )
          .eq("type", "marriage")
          .or(
            `person_a.in.(${childrenIds.join(",")}),person_b.in.(${childrenIds.join(",")})`,
          );

        if (childrenMarriages) {
          childrenMarriages.forEach((m) => {
            const isAChild = childrenIds.includes(m.person_a);
            const childPerson = isAChild ? m.person_a_data : m.person_b_data;
            const spousePerson = isAChild ? m.person_b_data : m.person_a_data;

            if (spousePerson && childPerson) {
              const spouseGender = spousePerson.gender;
              let noteLabel = `Vợ/chồng của ${childPerson.full_name}`;
              if (spouseGender === "female")
                noteLabel = `Con dâu (vợ của ${childPerson.full_name})`;
              if (spouseGender === "male")
                noteLabel = `Con rể (chồng của ${childPerson.full_name})`;

              // Append existing marriage note if any
              if (m.note) noteLabel += ` - ${m.note}`;

              formattedRels.push({
                id: m.id + "_inlaw",
                type: "marriage",
                direction: "child_in_law",
                targetPerson: spousePerson,
                note: noteLabel,
              });
            }
          });
        }
      }

      if (onStatsLoaded) {
        const biologicalChildrenList = formattedRels.filter(
          (r) => r.direction === "child" && r.type === "biological_child",
        );
        const biologicalChildren = biologicalChildrenList.length;
        const maleBiologicalChildren = biologicalChildrenList.filter(
          (c) => c.targetPerson.gender === "male",
        ).length;
        const femaleBiologicalChildren = biologicalChildrenList.filter(
          (c) => c.targetPerson.gender === "female",
        ).length;

        const daughterInLaw = formattedRels.filter(
          (r) =>
            r.direction === "child_in_law" &&
            r.targetPerson.gender === "female",
        ).length;
        const sonInLaw = formattedRels.filter(
          (r) =>
            r.direction === "child_in_law" && r.targetPerson.gender === "male",
        ).length;

        // Fetch Grandchildren mapping
        let paternalGrandchildren = 0;
        let maternalGrandchildren = 0;
        if (childrenIds.length > 0) {
          const { data: grandchildrenData } = await supabase
            .from("relationships")
            .select("id, person_a")
            .in("type", ["biological_child", "adopted_child"])
            .in("person_a", childrenIds);

          if (grandchildrenData) {
            const maleChildrenIds = formattedRels
              .filter(
                (r) =>
                  r.direction === "child" && r.targetPerson.gender === "male",
              )
              .map((r) => r.targetPerson.id);
            const femaleChildrenIds = formattedRels
              .filter(
                (r) =>
                  r.direction === "child" && r.targetPerson.gender === "female",
              )
              .map((r) => r.targetPerson.id);

            paternalGrandchildren = grandchildrenData.filter((g) =>
              maleChildrenIds.includes(g.person_a),
            ).length;
            maternalGrandchildren = grandchildrenData.filter((g) =>
              femaleChildrenIds.includes(g.person_a),
            ).length;
          }
        }

        onStatsLoaded({
          biologicalChildren,
          maleBiologicalChildren,
          femaleBiologicalChildren,
          paternalGrandchildren,
          maternalGrandchildren,
          sonInLaw,
          daughterInLaw,
        });
      }

      setRelationships(formattedRels);
    } catch (err) {
      console.error("Error fetching relationships:", err);
    } finally {
      setLoading(false);
    }
  }, [personId, supabase, onStatsLoaded]);

  useEffect(() => {
    // All state updates in fetchRelationships follow the asynchronous query.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchRelationships();
  }, [fetchRelationships]);

  // Search for people to add
  useEffect(() => {
    const searchPeople = async () => {
      if (searchTerm.length < 2) {
        setSearchResults([]);
        return;
      }

      const { data } = await supabase
        .from("persons")
        .select("*")
        .ilike("full_name", `%${searchTerm}%`)
        .neq("id", personId) // Exclude self
        .limit(5);

      if (data) setSearchResults(data);
    };

    const timeoutId = setTimeout(searchPeople, 300);
    return () => clearTimeout(timeoutId);
  }, [searchTerm, personId, supabase]);

  // Fetch recent members when opening Add form
  useEffect(() => {
    if (isAdding && recentMembers.length === 0) {
      const fetchRecent = async () => {
        const { data } = await supabase
          .from("persons")
          .select("*")
          .neq("id", personId)
          .order("created_at", { ascending: false })
          .limit(10);
        if (data) setRecentMembers(data);
      };
      fetchRecent();
    }
  }, [isAdding, personId, supabase, recentMembers.length]);

  const handleAddRelationship = async () => {
    if (!selectedTargetId) return;
    setProcessing(true);
    setError(null);

    try {
      let personA = personId;
      let personB = selectedTargetId;
      // Default: I am A, Target is B.

      // Setup payload based on logic
      // Marriage: Order doesn't strictly matter logically, but consistency is good.
      // Parent/Child:
      //    Relationship Type: biological_child
      //    Column A: Parent
      //    Column B: Child

      if (newRelDirection === "parent") {
        // Target is Parent (A), I am Child (B)
        personA = selectedTargetId;
        personB = personId;
      } else if (newRelDirection === "child") {
        // I am Parent (A), Target is Child (B)
        personA = personId;
        personB = selectedTargetId;
      }

      // Determine Type
      let type: RelationshipType = "biological_child";
      if (newRelDirection === "spouse") type = "marriage";
      else if (newRelType === "adopted_child") type = "adopted_child";

      const { error } = await supabase.from("relationships").insert({
        person_a: personA,
        person_b: personB,
        type: type,
        note: newRelNote ? newRelNote : null,
      });

      if (error) throw error;

      // Auto-update target person generation and is_in_law if currently missing
      try {
        const { data: targetPerson } = await supabase
          .from("persons")
          .select("generation, is_in_law")
          .eq("id", selectedTargetId)
          .single();

        if (
          targetPerson &&
          (targetPerson.generation == null || targetPerson.is_in_law == null)
        ) {
          const updates: { generation?: number; is_in_law?: boolean } = {};

          if (targetPerson.generation == null && person.generation != null) {
            if (newRelDirection === "child")
              updates.generation = person.generation + 1;
            else if (newRelDirection === "parent")
              updates.generation = person.generation - 1;
            else if (newRelDirection === "spouse")
              updates.generation = person.generation;
          }

          if (targetPerson.is_in_law == null) {
            if (newRelDirection === "child" || newRelDirection === "parent")
              updates.is_in_law = false;
            else if (newRelDirection === "spouse")
              updates.is_in_law = person.is_in_law === true ? false : true;
          }

          if (Object.keys(updates).length > 0) {
            await supabase
              .from("persons")
              .update(updates)
              .eq("id", selectedTargetId);
          }
        }
      } catch (err) {
        console.error("Failed to auto-update target person properties", err);
      }

      setIsAdding(false);
      setSearchTerm("");
      setSelectedTargetId(null);
      setNewRelNote("");
      fetchRelationships();
      router.refresh();
    } catch (err: unknown) {
      console.error(err);
      setError("Không thể thêm mối quan hệ. Hãy thử lại.");
      setTimeout(() => setError(null), 5000);
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkAdd = async () => {
    // Filter out rows without a name
    const validChildren = bulkChildren.filter((c) => c.name.trim() !== "");
    if (validChildren.length === 0) {
      setError("Vui lòng nhập ít nhất tên của 1 người con.");
      setTimeout(() => setError(null), 5000);
      return;
    }

    setProcessing(true);
    setError(null);
    const failed: typeof bulkChildren = [];
    try {
      for (const child of validChildren) {
        let id = child.savedId;
        const parents = child.missingParents ?? [
          personId,
          ...(selectedSpouseId && selectedSpouseId !== "unknown"
            ? [selectedSpouseId]
            : []),
        ];
        const missing = [...parents];
        try {
          if (!id) {
            const { data, error } = await supabase
              .from("persons")
              .insert({
                full_name: child.name.trim(),
                gender: child.gender,
                is_in_law: false,
                generation:
                  person.generation == null ? null : person.generation + 1,
                birth_year: parseInt(child.birthYear) || null,
                birth_order: parseInt(child.birthOrder) || null,
              })
              .select("id")
              .single();
            if (error || !data) throw error;
            id = data.id;
          }
          for (const parent of parents) {
            const { error } = await supabase.from("relationships").upsert(
              {
                person_a: parent,
                person_b: id,
                type: "biological_child",
              },
              { onConflict: "person_a,person_b,type", ignoreDuplicates: true },
            );
            if (!error) missing.splice(missing.indexOf(parent), 1);
          }
        } catch {
          // Giữ cả những quan hệ chưa kịp gửi nếu mất kết nối.
        }
        if (missing.length) {
          failed.push(
            id ? { ...child, savedId: id, missingParents: missing } : child,
          );
        }
      }

      if (!failed.length) {
        setIsAddingBulk(false);
        setBulkChildren([
          {
            name: "",
            gender: "male",
            birthYear: "",
            birthOrder: "1",
            isProcessing: false,
          },
        ]);
        setSelectedSpouseId("");
      } else {
        setBulkChildren(failed);
        const names = failed.map((c) => c.name.trim()).join(", ");
        setError(
          `Chưa lưu đủ cho ${names}. Bấm lưu lại để thử phần còn thiếu.`,
        );
      }
      fetchRelationships();
      router.refresh();
    } finally {
      setProcessing(false);
    }
  };

  const handleQuickAddSpouse = async () => {
    if (!newSpouseName.trim()) {
      setError("Vui lòng nhập tên Vợ/Chồng.");
      setTimeout(() => setError(null), 5000);
      return;
    }

    setProcessing(true);
    setError(null);
    try {
      // Determine default gender based on current person defined in personGender prop
      // Default to opposite. If original is other, default to female (arbitrary choice, or let user pick, but standard says opposite)
      const newSpouseGender =
        personGender === "male"
          ? "female"
          : personGender === "female"
            ? "male"
            : "female";

      const personPayload: {
        full_name: string;
        gender: "male" | "female" | "other";
        birth_year?: number;
        is_in_law?: boolean;
        generation?: number;
      } = {
        full_name: newSpouseName.trim(),
        gender: newSpouseGender,
        is_in_law: person.is_in_law === true ? false : true,
      };

      if (person.generation != null) {
        personPayload.generation = person.generation;
      }

      if (newSpouseBirthYear.trim() !== "") {
        const year = parseInt(newSpouseBirthYear);
        if (!isNaN(year)) personPayload.birth_year = year;
      }

      // 1. Insert Person
      const { data: newPersonData, error: insertError } = await supabase
        .from("persons")
        .insert(personPayload)
        .select("id")
        .single();

      if (insertError || !newPersonData) throw insertError;

      const newSpouseId = newPersonData.id;

      // 2. Insert Marriage Relationship
      const { error: relError } = await supabase.from("relationships").insert({
        person_a: personId,
        person_b: newSpouseId,
        type: "marriage",
        note: newSpouseNote.trim() || null,
      });

      if (relError) throw relError;

      setIsAddingSpouse(false);
      setNewSpouseName("");
      setNewSpouseBirthYear("");
      setNewSpouseNote("");
      fetchRelationships();
      router.refresh();
    } catch (err: unknown) {
      console.error(err);
      setError("Không thể thêm vợ/chồng. Hãy thử lại.");
      setTimeout(() => setError(null), 5000);
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async ({
    id: relId,
    targetPerson,
  }: EnrichedRelationship) => {
    if (
      !(await hoi({
        ten: `Xóa quan hệ giữa ${person.full_name} và ${targetPerson.full_name}?`,
        noi: "Hai hồ sơ vẫn còn. Không thể hoàn tác.",
        nut: "Xóa",
      }))
    )
      return;
    try {
      const { error } = await supabase
        .from("relationships")
        .delete()
        .eq("id", relId);
      if (error) throw error;
      fetchRelationships();
      router.refresh();
    } catch {
      await hoi({ ten: "Chưa xóa được quan hệ. Hãy thử lại.", chiBao: true });
    }
  };
  const groupByType = (type: string) =>
    relationships
      .filter((r) => r.direction === type)
      .sort((a, b) => {
        const yearA = a.targetPerson.birth_year;
        const yearB = b.targetPerson.birth_year;
        if (yearA == null && yearB == null) return 0;
        if (yearA == null) return 1;
        if (yearB == null) return -1;
        return yearA - yearB;
      });

  if (loading) return <div className="text-secondary text-base">Đang tải…</div>;

  return (
    <div className="min-w-0 space-y-5 wrap-anywhere [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-(--son)">
      {hop}
      {Object.entries({
        parent: "Cha mẹ",
        spouse: "Vợ chồng",
        child: "Các con",
        child_in_law: "Con dâu, con rể",
      }).map(([group, title]) => {
        const items = groupByType(group);
        if (!items.length && !isAdmin) return null;
        return (
          <section key={group}>
            <h4 className="tieu-muc">{title}</h4>
            {items.length ? (
              <ul>
                {items.map((rel) => (
                  <li className="flex items-center gap-2" key={rel.id}>
                    <button
                      type="button"
                      className="flex items-center gap-2 min-w-0 flex-1 rounded-xl text-left hover:bg-(--lua-nen)"
                      onClick={() => handlePersonClick(rel.targetPerson.id)}
                    >
                      <ChanDung person={rel.targetPerson} />
                      <span className="min-w-0">
                        <strong>{rel.targetPerson.full_name}</strong>
                        {rel.note && <span className="nhan">{rel.note}</span>}
                        {canEdit && rel.type === "adopted_child" && (
                          <span className="nhan">Con nuôi</span>
                        )}
                      </span>
                    </button>
                    {canEdit && rel.direction !== "child_in_law" && (
                      <button
                        type="button"
                        className="grid size-12 shrink-0 place-items-center rounded-full text-(--son) hover:bg-(--lua-nen)"
                        aria-label={`Xóa quan hệ với ${rel.targetPerson.full_name}`}
                        title="Xóa quan hệ"
                        onClick={() => handleDelete(rel)}
                      >
                        <Trash2 className="size-5" aria-hidden />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Chưa có thông tin.</p>
            )}
          </section>
        );
      })}
      {canEdit && !isAdding && !isAddingBulk && !isAddingSpouse && (
        <div className="flex flex-wrap gap-2">
          <button className="nut" onClick={() => setIsAdding(true)}>
            Thêm quan hệ
          </button>
          <button className="nut" onClick={() => setIsAddingBulk(true)}>
            Thêm con
          </button>
          <button className="nut" onClick={() => setIsAddingSpouse(true)}>
            Thêm vợ hoặc chồng
          </button>
        </div>
      )}
      {/* Add Form (Admin) */}
      {canEdit && isAdding && (
        <div className="min-w-0">
          <h4 className="tieu-muc">Thêm quan hệ</h4>

          <div className="space-y-3">
            <div>
              <label htmlFor="rel-note" className="nhan">
                Ghi chú
              </label>
              <input
                id="rel-note"
                name="rel-note"
                type="text"
                placeholder="Ví dụ như vợ cả"
                value={newRelNote}
                onChange={(e) => setNewRelNote(e.target.value)}
                className="o-nhap"
              />
            </div>

            <div>
              <label htmlFor="rel-direction" className="nhan">
                Loại quan hệ
              </label>
              <select
                id="rel-direction"
                name="rel-direction"
                value={newRelDirection}
                onChange={(e) =>
                  setNewRelDirection(
                    e.target.value as "parent" | "child" | "spouse",
                  )
                }
                className="o-nhap"
              >
                <option value="parent">Là con của</option>
                <option value="spouse">Là vợ hoặc chồng của</option>
                <option value="child">Là cha hoặc mẹ của</option>
              </select>
            </div>

            {/* Child Type Sub-selection */}
            {(newRelDirection === "child" || newRelDirection === "parent") && (
              <div>
                <label htmlFor="rel-type" className="nhan">
                  Chi tiết
                </label>
                <select
                  id="rel-type"
                  name="rel-type"
                  value={newRelType}
                  onChange={(e) =>
                    setNewRelType(e.target.value as RelationshipType)
                  }
                  className="o-nhap"
                >
                  <option value="biological_child">Con ruột</option>
                  <option value="adopted_child">Con nuôi</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="rel-search" className="nhan">
                Tìm người thân
              </label>
              <input
                id="rel-search"
                name="rel-search"
                type="text"
                placeholder="Nhập tên để tìm..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="o-nhap"
              />
              {/* Search Results Dropdown */}
              {(searchResults.length > 0 ||
                (searchTerm.length === 0 &&
                  !selectedTargetId &&
                  recentMembers.length > 0)) && (
                <div className="mt-2 max-h-64 overflow-y-auto">
                  <div className="sticky top-0 z-1 bg-(--lua-the) py-2 font-semibold">
                    {searchResults.length > 0 ? "Kết quả tìm kiếm" : "Vừa thêm"}
                  </div>
                  {(searchResults.length > 0
                    ? searchResults
                    : recentMembers
                  ).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setSelectedTargetId(p.id);
                        setSearchTerm(p.full_name);
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl text-left hover:bg-(--lua-nen)"
                    >
                      <ChanDung person={p} className="[--co:3rem]" />
                      <span className="flex-1 min-w-0">{p.full_name}</span>
                      <span className="text-base text-secondary">
                        {formatDisplayDate(
                          p.birth_year,
                          p.birth_month,
                          p.birth_day,
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {selectedTargetId && (
                <p className="text-base text-secondary mt-1">
                  Đã chọn: {searchTerm}
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="loi">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                onClick={handleAddRelationship}
                disabled={!selectedTargetId || processing}
                className="nut chinh"
              >
                {processing ? "Đang lưu..." : "Lưu"}
              </button>
              <button
                onClick={() => {
                  setIsAdding(false);
                  setSelectedTargetId(null);
                  setSearchTerm("");
                  setNewRelNote("");
                }}
                className="nut"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Add Children Form (Admin) */}
      {canEdit && isAddingBulk && (
        <div className="min-w-0">
          <h4 className="tieu-muc">Thêm con</h4>

          <fieldset disabled={processing} className="min-w-0 space-y-4">
            <div>
              <label htmlFor="bulk-spouse" className="nhan">
                Cha hoặc mẹ còn lại
              </label>
              <select
                id="bulk-spouse"
                name="bulk-spouse"
                disabled={bulkChildren.some((c) => c.savedId)}
                value={selectedSpouseId}
                onChange={(e) => setSelectedSpouseId(e.target.value)}
                className="o-nhap"
              >
                <option value="unknown">Chưa rõ hoặc chưa thêm</option>
                {groupByType("spouse").map((rel) => (
                  <option key={rel.id} value={rel.targetPerson.id}>
                    {rel.targetPerson.full_name}{" "}
                    {rel.note ? `(${rel.note})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3">
              {bulkChildren.map((child, index) => (
                <fieldset
                  disabled={!!child.savedId}
                  key={index}
                  className="min-w-0 border-t border-(--lua-vien) pt-2"
                >
                  {/* Header: number + remove */}
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-semibold">Người con {index + 1}</span>
                    <button
                      onClick={() => {
                        const newBulk = bulkChildren.filter(
                          (_, i) => i !== index,
                        );
                        if (newBulk.length === 0) {
                          newBulk.push({
                            name: "",
                            gender: "male",
                            birthYear: "",
                            birthOrder: "1",
                            isProcessing: false,
                          });
                        }
                        setBulkChildren(newBulk);
                      }}
                      className="nut-dong"
                      aria-label={`Bỏ dòng ${index + 1}`}
                    >
                      <X aria-hidden className="size-5" />
                    </button>
                  </div>
                  {/* Fields */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label
                        className="nhan"
                        htmlFor={`child-birth-order-${index}`}
                      >
                        Con thứ
                      </label>
                      <input
                        id={`child-birth-order-${index}`}
                        name={`child-birth-order-${index}`}
                        type="number"
                        min="1"
                        value={child.birthOrder}
                        onChange={(e) => {
                          const newBulk = [...bulkChildren];
                          newBulk[index].birthOrder = e.target.value;
                          setBulkChildren(newBulk);
                        }}
                        className="o-nhap"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="nhan" htmlFor={`child-name-${index}`}>
                        Họ và tên *
                      </label>
                      <input
                        id={`child-name-${index}`}
                        name={`child-name-${index}`}
                        type="text"
                        value={child.name}
                        onChange={(e) => {
                          const newBulk = [...bulkChildren];
                          newBulk[index].name = e.target.value;
                          setBulkChildren(newBulk);
                        }}
                        className="o-nhap"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="nhan" htmlFor={`child-gender-${index}`}>
                        Giới tính
                      </label>
                      <select
                        id={`child-gender-${index}`}
                        name={`child-gender-${index}`}
                        value={child.gender}
                        onChange={(e) => {
                          const newBulk = [...bulkChildren];
                          newBulk[index].gender = e.target.value as
                            "male" | "female" | "other";
                          setBulkChildren(newBulk);
                        }}
                        className="o-nhap"
                      >
                        <option value="male">Nam</option>
                        <option value="female">Nữ</option>
                        <option value="other">Khác</option>
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label
                        className="nhan"
                        htmlFor={`child-birth-year-${index}`}
                      >
                        Năm sinh
                      </label>
                      <input
                        id={`child-birth-year-${index}`}
                        name={`child-birth-year-${index}`}
                        type="number"
                        value={child.birthYear}
                        onChange={(e) => {
                          const newBulk = [...bulkChildren];
                          newBulk[index].birthYear = e.target.value;
                          setBulkChildren(newBulk);
                        }}
                        className="o-nhap"
                      />
                    </div>
                  </div>
                  {child.savedId && (
                    <p className="mt-2 text-base">
                      Đã lưu hồ sơ, còn thiếu quan hệ với cha mẹ.
                    </p>
                  )}
                </fieldset>
              ))}

              <button
                onClick={() => {
                  const nextOrder = String(bulkChildren.length + 1);
                  setBulkChildren([
                    ...bulkChildren,
                    {
                      name: "",
                      gender: "male",
                      birthYear: "",
                      birthOrder: nextOrder,
                      isProcessing: false,
                    },
                  ]);
                }}
                className="nut"
              >
                + Thêm dòng
              </button>
            </div>

            {error && (
              <p role="alert" className="loi">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                onClick={handleBulkAdd}
                disabled={
                  processing || bulkChildren.every((c) => c.name.trim() === "")
                }
                className="nut chinh"
              >
                {processing ? "Đang lưu..." : "Lưu tất cả"}
              </button>
              <button
                onClick={() => {
                  setError(null);
                  setIsAddingBulk(false);
                  setBulkChildren([
                    {
                      name: "",
                      gender: "male",
                      birthYear: "",
                      birthOrder: "1",
                      isProcessing: false,
                    },
                  ]);
                  setSelectedSpouseId("");
                }}
                className="nut"
              >
                Hủy
              </button>
            </div>
          </fieldset>
        </div>
      )}

      {/* Quick Add Spouse Form (Admin) */}
      {canEdit && isAddingSpouse && (
        <div className="min-w-0">
          <h4 className="tieu-muc">Thêm vợ hoặc chồng</h4>

          <div className="space-y-3">
            <div>
              <label htmlFor="spouse-name" className="nhan">
                Họ và tên <span className="text-(--son)">*</span>
              </label>
              <input
                id="spouse-name"
                name="spouse-name"
                type="text"
                placeholder="Nhập họ và tên..."
                value={newSpouseName}
                onChange={(e) => setNewSpouseName(e.target.value)}
                className="o-nhap"
              />
            </div>
            <div>
              <label htmlFor="spouse-birth-year" className="nhan">
                Năm sinh
              </label>
              <input
                id="spouse-birth-year"
                name="spouse-birth-year"
                type="number"
                placeholder="1980"
                value={newSpouseBirthYear}
                onChange={(e) => setNewSpouseBirthYear(e.target.value)}
                className="o-nhap"
              />
            </div>
            <div>
              <label htmlFor="spouse-note" className="nhan">
                Ghi chú
              </label>
              <input
                id="spouse-note"
                name="spouse-note"
                type="text"
                placeholder="Tuỳ chọn..."
                value={newSpouseNote}
                onChange={(e) => setNewSpouseNote(e.target.value)}
                className="o-nhap"
              />
            </div>
            <p>Giới tính tự điền: {personGender === "female" ? "Nam" : "Nữ"}</p>{" "}
            {error && (
              <p role="alert" className="loi">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                onClick={handleQuickAddSpouse}
                disabled={!newSpouseName.trim() || processing}
                className="nut chinh"
              >
                {processing ? "Đang lưu..." : "Lưu"}
              </button>
              <button
                onClick={() => {
                  setIsAddingSpouse(false);
                  setNewSpouseName("");
                  setNewSpouseBirthYear("");
                  setNewSpouseNote("");
                }}
                className="nut"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
