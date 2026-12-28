"use client";

import {
  MemberListContext,
  useMemberListView,
} from "@/context/MemberListContext";
import { Person, RelationshipType } from "@/types";
import { formatDisplayDate } from "@/utils/dateHelpers";
import { useXacNhan } from "./chung/HopThoai";
import { createClient } from "@/utils/supabase/client";
import { conThuTiep, gioiTheoTen, noiQuanHe } from "@/utils/thu-bac";
import { Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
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
  const [loadError, setLoadError] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [savedSpouseId, setSavedSpouseId] = useState<string | null>(null);
  // Mã đặt sẵn: mất phản hồi rồi bấm lại vẫn là một người.
  const newSpouseId = useRef("");
  const [fatherOrders, setFatherOrders] = useState(new Map<string, number>());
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
      newId?: string;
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

      if (formattedRels.some((r) => !r.targetPerson)) throw new Error();
      // Con khác mẹ vẫn chung thứ tự theo cha.
      const orders = new Map<string, number>();
      if (canEdit && personGender !== "male") {
        for (const { direction, targetPerson: father } of formattedRels) {
          if (direction !== "spouse" || father.gender !== "male") continue;
          const { data, error } = await supabase.from("relationships")
            .select("child:persons!person_b(birth_order)")
            .eq("person_a", father.id)
            .in("type", ["biological_child", "adopted_child"]);
          if (error) throw error;
          orders.set(father.id, conThuTiep(data.flatMap((r) => r.child)));
        }
      }
      setFatherOrders(orders);

      // Fetch in-laws (spouses of children)
      const childrenIds = formattedRels
        .filter((r) => r.direction === "child")
        .map((r) => r.targetPerson.id);

      if (childrenIds.length > 0) {
        const { data: childrenMarriages, error } = await supabase
          .from("relationships")
          .select(
            `*, person_a_data:persons!person_a(*), person_b_data:persons!person_b(*)`,
          )
          .eq("type", "marriage")
          .or(
            `person_a.in.(${childrenIds.join(",")}),person_b.in.(${childrenIds.join(",")})`,
          );

        if (error) throw error;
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
          const { data: grandchildrenData, error } = await supabase
            .from("relationships")
            .select("id, person_a")
            .in("type", ["biological_child", "adopted_child"])
            .in("person_a", childrenIds);

          if (error) throw error;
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
      setLoadError(false);
    } catch (err) {
      setLoadError(true);
      console.error("Error fetching relationships:", err);
    } finally {
      setLoading(false);
    }
  }, [personId, supabase, onStatsLoaded, canEdit, personGender]);

  useEffect(() => {
    // All state updates in fetchRelationships follow the asynchronous query.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchRelationships();
  }, [fetchRelationships]);

  // Search for people to add
  useEffect(() => {
    const term = searchTerm.trim();
    if (!isAdding || selectedTargetId || !term) return;
    const controller = new AbortController();
    const timeoutId = setTimeout(async () => {
      const { data, error } = await supabase
        .from("persons")
        .select("*")
        .ilike("full_name", `%${term}%`)
        .neq("id", personId)
        .limit(5)
        .abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      setSearchResults(data ?? []);
      setSearchMessage(
        error
          ? "Không tìm được người thân. Hãy thử lại."
          : data?.length
            ? ""
            : "Không tìm thấy người phù hợp.",
      );
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timeoutId);
    };
  }, [searchTerm, personId, supabase, selectedTargetId, isAdding]);

  // Fetch recent members when opening Add form
  useEffect(() => {
    if (isAdding && !searchTerm && recentMembers.length === 0) {
      const controller = new AbortController();
      const fetchRecent = async () => {
        const { data, error } = await supabase
          .from("persons")
          .select("*")
          .neq("id", personId)
          .order("created_at", { ascending: false })
          .limit(10)
          .abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error) setSearchMessage("Không tải được danh sách người vừa thêm.");
        if (data) setRecentMembers(data);
      };
      void fetchRecent();
      return () => controller.abort();
    }
  }, [isAdding, personId, supabase, recentMembers.length, searchTerm]);

  const handleAddRelationship = async () => {
    if (!selectedTargetId || processing || loadError) return;
    if (
      relationships.some(
        (r) =>
          r.targetPerson.id === selectedTargetId &&
          r.direction === newRelDirection,
      )
    ) {
      setError("Hai người đã có quan hệ này.");
      return;
    }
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

      const result = await noiQuanHe(
        supabase,
        {
          person_a: personA,
          person_b: personB,
          type,
          note: newRelNote || null,
        },
        (count) =>
          hoi({
            ten: `Đời hoặc vai của ${count} người khác cũng đổi theo. Vẫn nối?`,
            nut: "Nối",
          }),
      );
      if (result === "huy") return;
      if (result === "vong-lap") {
        setError(
          "Không nối được vì người này sẽ thành tổ tiên của chính mình. Hãy kiểm tra lại.",
        );
        return;
      }
      if (result === "chua-tinh-doi")
        await hoi({
          ten: "Đã lưu quan hệ, chưa tính lại được đời. Hãy mở mục Kiểm tra trong Quản lý.",
          chiBao: true,
        });

      setNewRelType("biological_child");
      setIsAdding(false);
      setSearchTerm("");
      setSelectedTargetId(null);
      setNewRelNote("");
      await fetchRelationships();
      router.refresh();
    } catch (err: unknown) {
      console.error(err);
      setError("Không thể thêm mối quan hệ. Hãy thử lại.");
    } finally {
      setProcessing(false);
    }
  };

  const handleBulkAdd = async () => {
    if (processing || loadError) return;
    if (!selectedSpouseId && groupByType("spouse").length > 1) {
      setError("Hãy chọn cha hoặc mẹ còn lại.");
      return;
    }
    if (bulkChildren.some((c) => !c.name.trim())) {
      setError("Hãy nhập tên từng người con hoặc bỏ dòng trống.");
      return;
    }
    if (
      bulkChildren.some((c) =>
        [c.birthYear, c.birthOrder].some(
          (v) => v && (!Number.isInteger(Number(v)) || Number(v) < 1),
        ),
      )
    ) {
      setError("Năm sinh và thứ tự con phải là số nguyên dương.");
      return;
    }
    setProcessing(true);
    setError(null);
    const failed: typeof bulkChildren = [];
    try {
      for (const child of bulkChildren) {
        let id = child.savedId;
        const newId = child.newId ?? crypto.randomUUID();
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
              .upsert({
                id: newId,
                full_name: child.name.trim(),
                gender: child.gender,
                is_in_law: false,
                generation:
                  person.generation == null ? null : person.generation + 1,
                birth_year: Number(child.birthYear) || null,
                birth_order: Number(child.birthOrder) || null,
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
            id ? { ...child, savedId: id, missingParents: missing } : { ...child, newId },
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
      await fetchRelationships();
      router.refresh();
    } finally {
      setProcessing(false);
    }
  };

  const handleQuickAddSpouse = async () => {
    if (processing || loadError) return;
    if (!newSpouseName.trim()) {
      setError("Hãy nhập tên vợ hoặc chồng.");
      return;
    }

    setProcessing(true);
    setError(null);
    let spouseId = savedSpouseId;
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
        const year = Number(newSpouseBirthYear);
        if (!Number.isInteger(year) || year < 1) {
          setError("Năm sinh phải là số nguyên dương.");
          return;
        }
        personPayload.birth_year = year;
      }

      if (!spouseId) {
        const { data: newPersonData, error: insertError } = await supabase
          .from("persons")
          .upsert({ id: (newSpouseId.current ||= crypto.randomUUID()), ...personPayload })
          .select("id")
          .single();

        if (insertError || !newPersonData) throw insertError;

        spouseId = newPersonData.id;
        setSavedSpouseId(spouseId);
      }

      // 2. Insert Marriage Relationship
      const { error: relError } = await supabase.from("relationships").upsert(
        {
          person_a: personId,
          person_b: spouseId,
          type: "marriage",
          note: newSpouseNote.trim() || null,
        },
        { onConflict: "person_a,person_b,type", ignoreDuplicates: true },
      );

      if (relError) throw relError;

      setSavedSpouseId(null);
      newSpouseId.current = "";
      setIsAddingSpouse(false);
      setNewSpouseName("");
      setNewSpouseBirthYear("");
      setNewSpouseNote("");
      await fetchRelationships();
      router.refresh();
    } catch (err: unknown) {
      console.error(err);
      setError(
        spouseId
          ? "Đã thêm hồ sơ. Bấm Lưu lại để nối quan hệ vợ chồng."
          : "Chưa thêm được hồ sơ. Hãy thử lại.",
      );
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
    setProcessing(true);
    try {
      const { error } = await supabase
        .from("relationships")
        .delete()
        .eq("id", relId)
        .select("id")
        .single();
      if (error) throw error;
      await fetchRelationships();
      router.refresh();
    } catch {
      await hoi({ ten: "Chưa xóa được quan hệ. Hãy thử lại.", chiBao: true });
    } finally {
      setProcessing(false);
    }
  };
  const groupByType = (type: string) =>
    relationships
      .filter((r) => r.direction === type)
      .sort((a, b) => {
        if (type === "child") {
          const order = (a.targetPerson.birth_order ?? Infinity) -
            (b.targetPerson.birth_order ?? Infinity);
          if (order) return order;
        }
        const yearA = a.targetPerson.birth_year;
        const yearB = b.targetPerson.birth_year;
        if (yearA == null && yearB == null) return 0;
        if (yearA == null) return 1;
        if (yearB == null) return -1;
        return yearA - yearB;
      });

  const nextOrderFor = (spouse: string) =>
    fatherOrders.get(spouse) ?? conThuTiep(groupByType("child").map((r) => r.targetPerson));

  if (loading) return <div className="text-secondary text-base">Đang tải…</div>;

  return (
    <div className="min-w-0 space-y-5 wrap-anywhere [&_button]:focus-visible:outline-2 [&_button]:focus-visible:outline-(--son)">
      {hop}
      {loadError && (
        <p role="alert" className="loi">
          Không tải được quan hệ gia đình. Hãy tải lại trang.
        </p>
      )}
      {Object.entries({
        parent: "Cha mẹ",
        spouse: "Vợ chồng",
        child: "Các con",
        child_in_law: "Con dâu, con rể",
      }).map(([group, title]) => {
        const items = groupByType(group);
        if (!items.length) return null;
        return (
          <section key={group}>
            <h4 className="tieu-muc">{title}</h4>
            <ul>
              {items.map((rel) => (
                <li className="flex items-center gap-2" key={rel.id}>
                  <button
                    type="button"
                    className="flex items-center gap-2 min-w-0 flex-1 rounded-xl text-left hover:bg-(--lua-nen)"
                    disabled={processing}
                    onClick={() => handlePersonClick(rel.targetPerson.id)}
                  >
                    <ChanDung person={rel.targetPerson} />
                    <span className="min-w-0">
                      <strong className="font-(family-name:--serif)">
                        {rel.targetPerson.full_name}
                      </strong>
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
                      disabled={processing || loadError || isAddingBulk}
                      title="Xóa quan hệ"
                      onClick={() => handleDelete(rel)}
                    >
                      <Trash2 className="size-5" aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {canEdit && !loadError && !isAdding && !isAddingBulk && !isAddingSpouse && (
        <div className="flex flex-wrap gap-2">
          <button
            className="nut"
            disabled={processing}
            onClick={() => {
              setError(null);
              setIsAdding(true);
            }}
          >
            Thêm quan hệ
          </button>
          <button
            className="nut"
            disabled={processing}
            onClick={() => {
              setError(null);
              const spouses = groupByType("spouse");
              const spouse = spouses.length === 1 ? spouses[0].targetPerson.id :
                spouses.length ? "" : "unknown";
              setSelectedSpouseId(spouse);
              setBulkChildren([
                {
                  name: "",
                  gender: "male",
                  birthYear: "",
                  birthOrder: String(nextOrderFor(spouse)),
                  isProcessing: false,
                },
              ]);
              setIsAddingBulk(true);
            }}
          >
            Thêm con
          </button>
          <button
            className="nut"
            disabled={processing}
            onClick={() => {
              setError(null);
              setIsAddingSpouse(true);
            }}
          >
            Thêm vợ hoặc chồng
          </button>
        </div>
      )}
      {/* Add Form (Admin) */}
      {canEdit && isAdding && (
        <div className="min-w-0">
          <h4 className="tieu-muc">Thêm quan hệ</h4>

          <fieldset disabled={processing} className="min-w-0 space-y-3">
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
                placeholder="Nhập tên để tìm"
                value={searchTerm}
                onChange={(e) => {
                  setSelectedTargetId(null);
                  setSearchResults([]);
                  setSearchMessage("");
                  setError(null);
                  setSearchTerm(e.target.value);
                }}
                className="o-nhap"
              />
              {searchMessage && <p role="status">{searchMessage}</p>}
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
                        setSearchMessage("");
                        setSelectedTargetId(p.id);
                        setSearchTerm(p.full_name);
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center gap-2 rounded-xl text-left hover:bg-(--lua-nen)"
                    >
                      <ChanDung person={p} className="[--co:3rem]" />
                      <span className="flex-1 min-w-0 font-(family-name:--serif) font-bold">
                        {p.full_name}
                      </span>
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
                disabled={!selectedTargetId || processing || loadError}
                className="nut chinh"
              >
                {processing ? "Đang lưu…" : "Lưu"}
              </button>
              <button
                onClick={() => {
                  setSearchResults([]);
                  setSearchMessage("");
                  setNewRelType("biological_child");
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
          </fieldset>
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
                onChange={(e) => {
                  const id = e.target.value;
                  const old = nextOrderFor(selectedSpouseId);
                  if (bulkChildren.every((c, i) => Number(c.birthOrder) === old + i))
                    setBulkChildren(bulkChildren.map((c, i) => ({
                      ...c, birthOrder: String(nextOrderFor(id) + i),
                    })));
                  setSelectedSpouseId(id);
                }}
                className="o-nhap"
              >
                {groupByType("spouse").length > 1 && <option value="">Chọn người</option>}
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
                            birthOrder: child.birthOrder,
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
                          const guess = gioiTheoTen(e.target.value);
                          if (guess && !gioiTheoTen(newBulk[index].name))
                            newBulk[index].gender = guess;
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
                  const last = Math.max(
                    nextOrderFor(selectedSpouseId) - 1,
                    ...bulkChildren.map((child) => Number(child.birthOrder)),
                  );
                  const nextOrder = String(last + 1);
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
                  processing || loadError || bulkChildren.every((c) => c.name.trim() === "")
                }
                className="nut chinh"
              >
                {processing ? "Đang lưu…" : "Lưu tất cả"}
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

          <fieldset disabled={processing} className="min-w-0 space-y-3">
            <div>
              <label htmlFor="spouse-name" className="nhan">
                Họ và tên <span className="text-(--son)">*</span>
              </label>
              <input
                id="spouse-name"
                disabled={!!savedSpouseId}
                name="spouse-name"
                type="text"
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
                disabled={!!savedSpouseId}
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
                disabled={!!savedSpouseId}
                name="spouse-note"
                type="text"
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
                disabled={!newSpouseName.trim() || processing || loadError}
                className="nut chinh"
              >
                {processing ? "Đang lưu…" : "Lưu"}
              </button>
              <button
                onClick={() => {
                  setSavedSpouseId(null);
                  newSpouseId.current = "";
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
          </fieldset>
        </div>
      )}
    </div>
  );
}
