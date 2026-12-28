"use server";

import { getProfile, getSupabase } from "@/utils/supabase/queries";
import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * Payload shape cho file backup JSON.
 * Các field DB-managed (created_at, updated_at) được giữ để tham khảo
 * nhưng sẽ bị loại bỏ khi import lại.
 */
interface PersonExport {
  id: string;
  full_name: string;
  gender: "male" | "female" | "other";
  birth_year: number | null;
  birth_month: number | null;
  birth_day: number | null;
  death_year: number | null;
  death_month: number | null;
  death_day: number | null;
  death_lunar_year: number | null;
  death_lunar_month: number | null;
  death_lunar_day: number | null;
  is_deceased: boolean;
  is_in_law: boolean;
  birth_order: number | null;
  generation: number | null;
  other_names: string | null;
  avatar_url: string | null;
  note: string | null;
  // DB-managed fields (kept in export for traceability, stripped on import)
  created_at?: string;
  updated_at?: string;
}

interface RelationshipExport {
  id?: string;
  type: string;
  person_a: string;
  person_b: string;
  note?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface PersonDetailsPrivateExport {
  person_id: string;
  phone_number: string | null;
  occupation: string | null;
  current_residence: string | null;
}

interface CustomEventExport {
  id: string;
  name: string;
  content: string | null;
  event_date: string;
  location: string | null;
  created_by: string | null;
}

interface BackupPayload {
  version: number;
  timestamp: string;
  persons: PersonExport[];
  relationships: RelationshipExport[];
  person_details_private?: PersonDetailsPrivateExport[];
  custom_events?: CustomEventExport[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const UUID_REGEX =
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function isUuid(value: string | null | undefined) {
  return typeof value === "string" && UUID_REGEX.test(value);
}

// Các field được phép insert vào bảng persons (loại bỏ created_at/updated_at)
function sanitizePerson(
  p: PersonExport,
): Omit<PersonExport, "created_at" | "updated_at"> {
  return {
    id: p.id,
    full_name: p.full_name,
    gender: p.gender,
    birth_year: p.birth_year ?? null,
    birth_month: p.birth_month ?? null,
    birth_day: p.birth_day ?? null,
    death_year: p.death_year ?? null,
    death_month: p.death_month ?? null,
    death_day: p.death_day ?? null,
    death_lunar_year: p.death_lunar_year ?? null,
    death_lunar_month: p.death_lunar_month ?? null,
    death_lunar_day: p.death_lunar_day ?? null,
    is_deceased: p.is_deceased ?? false,
    is_in_law: p.is_in_law ?? false,
    birth_order: p.birth_order ?? null,
    generation: p.generation ?? null,
    other_names: p.other_names ?? null,
    avatar_url: p.avatar_url ?? null,
    note: p.note ?? null,
  };
}

function sanitizeRelationship(
  r: RelationshipExport,
): Omit<RelationshipExport, "id" | "created_at" | "updated_at"> {
  return {
    type: r.type,
    person_a: r.person_a,
    person_b: r.person_b,
    note: r.note ?? null,
  };
}

function sanitizeCustomEvent(
  e: CustomEventExport,
): Omit<CustomEventExport, "created_by"> {
  return {
    id: e.id,
    name: e.name,
    content: e.content ?? null,
    event_date: e.event_date,
    location: e.location ?? null,
  };
}

function buildPersonIdMap(persons: PersonExport[]) {
  const idMap = new Map<string, string>();

  for (const person of persons) {
    idMap.set(person.id, isUuid(person.id) ? person.id : randomUUID());
  }

  return idMap;
}

type ImportPayload = Omit<BackupPayload, "version" | "timestamp">;

function remapImportPayloadIds(importPayload: ImportPayload) {
  const personIdMap = buildPersonIdMap(importPayload.persons);

  return {
    persons: importPayload.persons.map((person) => ({
      ...person,
      id: personIdMap.get(person.id)!,
    })),
    relationships: importPayload.relationships.map((relationship) => ({
      ...relationship,
      person_a: personIdMap.get(relationship.person_a) ?? relationship.person_a,
      person_b: personIdMap.get(relationship.person_b) ?? relationship.person_b,
    })),
    person_details_private: (importPayload.person_details_private ?? []).map(
      (details) => ({
        ...details,
        person_id: personIdMap.get(details.person_id) ?? details.person_id,
      }),
    ),
    custom_events: (importPayload.custom_events ?? []).map((event) => ({
      ...event,
      id: isUuid(event.id) ? event.id : randomUUID(),
    })),
  };
}

function inferBirthOrdersFromRelationshipOrder(
  persons: PersonExport[],
  relationships: RelationshipExport[],
): PersonExport[] {
  const nextPersons = persons.map((p) => ({ ...p }));
  const personsById = new Map(nextPersons.map((p) => [p.id, p]));
  const parentChildren = new Map<string, string[]>();

  for (const r of relationships) {
    if (r.type !== "biological_child" && r.type !== "adopted_child") continue;
    if (!r.person_a || !r.person_b) continue;

    if (!parentChildren.has(r.person_a)) parentChildren.set(r.person_a, []);
    const children = parentChildren.get(r.person_a)!;
    if (!children.includes(r.person_b)) {
      children.push(r.person_b);
    }
  }

  for (const [, childIds] of parentChildren) {
    const sourceOrder = new Map(childIds.map((id, index) => [id, index]));
    const sorted = [...childIds].sort((a, b) => {
      const pa = personsById.get(a);
      const pb = personsById.get(b);

      const aOrder = pa?.birth_order ?? null;
      const bOrder = pb?.birth_order ?? null;
      if (aOrder != null && bOrder != null && aOrder !== bOrder) {
        return aOrder - bOrder;
      }

      const aYear = pa?.birth_year ?? Infinity;
      const bYear = pb?.birth_year ?? Infinity;
      if (aYear !== bYear) return aYear - bYear;

      const aSourceOrder = sourceOrder.get(a) ?? Infinity;
      const bSourceOrder = sourceOrder.get(b) ?? Infinity;
      if (aSourceOrder !== bSourceOrder) return aSourceOrder - bSourceOrder;

      return (pa?.full_name ?? "").localeCompare(pb?.full_name ?? "", "vi");
    });

    let order = 1;
    for (const childId of sorted) {
      const child = personsById.get(childId);
      if (!child || child.is_in_law) continue;
      if (child.birth_order == null) {
        child.birth_order = order;
      }
      order++;
    }
  }

  return nextPersons;
}

// ─── Export ───────────────────────────────────────────────────────────────────

export async function exportData(
  exportRootId?: string,
  includePrivate = !exportRootId,
  includeEvents = !exportRootId,
): Promise<BackupPayload | { error: string }> {
  const profile = await getProfile();
  if (profile?.role !== "admin" || !profile.is_active) {
    return { error: "Từ chối truy cập. Chỉ admin mới có quyền này." };
  }

  const supabase = await getSupabase();

  // Fetch ALL rows using pagination to avoid the 1000-row Supabase limit.
  const fetchAll = async (table: string, selectCols: string, orderBy: string) => {
    const allData: unknown[] = [];
    let total: number | null = null;
    const step = 1000;
    while (true) {
      const from = allData.length;
      const query = supabase
        .from(table)
        .select(selectCols, { count: "exact" })
        .order(orderBy, { ascending: true });
      if (orderBy !== "person_id") query.order("id");
      const { data, error, count } = await query.range(from, from + step - 1);
      if (error) throw error;
      total ??= count;
      if (!data || count !== total || (!data.length && from < (total ?? 0)))
        throw new Error("Không tải đủ dữ liệu.");
      allData.push(...data);
      if (total == null ? data.length < step : allData.length >= total) break;
    }
    return allData;
  };

  let allPersons: unknown[] = [];
  let allRels: unknown[] = [];
  let allPrivateDetails: unknown[] = [];
  let allCustomEvents: unknown[] = [];

  try {
    allPersons = await fetchAll(
      "persons",
      "id, full_name, gender, birth_year, birth_month, birth_day, death_year, death_month, death_day, death_lunar_year, death_lunar_month, death_lunar_day, is_deceased, is_in_law, birth_order, generation, other_names, avatar_url, note, created_at, updated_at",
      "created_at",
    );
    allRels = await fetchAll(
      "relationships",
      "id, type, person_a, person_b, note, created_at, updated_at",
      "created_at",
    );
    // person_details_private might not have created_at, order by person_id
    if (includePrivate) allPrivateDetails = await fetchAll(
      "person_details_private",
      "person_id, phone_number, occupation, current_residence",
      "person_id",
    );
    if (includeEvents) allCustomEvents = await fetchAll(
      "custom_events",
      "id, name, content, event_date, location, created_by",
      "event_date",
    );
  } catch (error: unknown) {
    return {
      error:
        "Lỗi tải dữ liệu: " +
        (error instanceof Error ? error.message : "Không rõ nguyên nhân"),
    };
  }

  // Có người vừa thêm giữa hai lần đọc thì tệp sẽ thiếu, không phục hồi được.
  const co = new Set((allPersons as PersonExport[]).map((p) => p.id));
  if (
    (allRels as RelationshipExport[]).some((r) => !co.has(r.person_a) || !co.has(r.person_b)) ||
    (allPrivateDetails as PersonDetailsPrivateExport[]).some((d) => !co.has(d.person_id))
  )
    return { error: "Gia phả vừa thay đổi. Hãy bấm lại." };

  let exportPersons = (allPersons ?? []) as PersonExport[];
  let exportRels = (allRels ?? []) as RelationshipExport[];
  let exportPrivateDetails = (allPrivateDetails ??
    []) as PersonDetailsPrivateExport[];
  const exportCustomEvents = (allCustomEvents ?? []) as CustomEventExport[];

  // If a root person is selected, filter the export to only their subtree
  if (exportRootId) {
    if (!exportPersons.some((p) => p.id === exportRootId))
      return { error: "Không tìm thấy người gốc. Hãy chọn lại nhánh." };
    const includedPersonIds = new Set<string>([exportRootId]);

    // Pre-calculate adjacency lists for O(1) lookup to improve performance with large datasets
    const childrenMap = new Map<string, string[]>();
    const spouseMap = new Map<string, string[]>();

    exportRels.forEach((r) => {
      if (r.type === "biological_child" || r.type === "adopted_child") {
        if (!childrenMap.has(r.person_a)) childrenMap.set(r.person_a, []);
        childrenMap.get(r.person_a)!.push(r.person_b);
      } else if (r.type === "marriage") {
        if (!spouseMap.has(r.person_a)) spouseMap.set(r.person_a, []);
        if (!spouseMap.has(r.person_b)) spouseMap.set(r.person_b, []);
        spouseMap.get(r.person_a)!.push(r.person_b);
        spouseMap.get(r.person_b)!.push(r.person_a);
      }
    });

    // 1. Traverse biological and adopted children recursively
    const findDescendants = (parentId: string) => {
      const children = childrenMap.get(parentId) || [];
      children.forEach((childId) => {
        if (!includedPersonIds.has(childId)) {
          includedPersonIds.add(childId);
          findDescendants(childId);
        }
      });
    };
    findDescendants(exportRootId);

    // 2. Add spouses for everyone in the tree so far
    const descendantsArray = Array.from(includedPersonIds); // snapshot current members
    descendantsArray.forEach((personId) => {
      const spouses = spouseMap.get(personId) || [];
      spouses.forEach((spouseId) => {
        includedPersonIds.add(spouseId);
      });
    });

    // 3. Filter the payload
    exportPersons = exportPersons.filter((p) => includedPersonIds.has(p.id));
    exportRels = exportRels.filter(
      (r) =>
        includedPersonIds.has(r.person_a) && includedPersonIds.has(r.person_b),
    );
    exportPrivateDetails = exportPrivateDetails.filter((d) =>
      includedPersonIds.has(d.person_id),
    );
  }

  return {
    version: 3, // v3: adds death_lunar_*, person_details_private, relationship note, custom_events
    timestamp: new Date().toISOString(),
    persons: exportPersons,
    relationships: exportRels,
    person_details_private: exportPrivateDetails,
    custom_events: exportCustomEvents,
  };
}

// ─── Import ───────────────────────────────────────────────────────────────────

/** suyThuTu: tệp GEDCOM không có con thứ nên phải suy. Tệp sao lưu thì giữ nguyên. */
export async function importData(importPayload: ImportPayload, suyThuTu = false) {
  const profile = await getProfile();
  if (profile?.role !== "admin" || !profile.is_active) {
    return { error: "Từ chối truy cập. Chỉ admin mới có quyền này." };
  }

  const supabase = await getSupabase();

  const { persons, relationships, person_details_private: details = [],
    custom_events: events = [] } = importPayload ?? {};
  if (!Array.isArray(persons) || !persons.length || !Array.isArray(relationships) ||
      !Array.isArray(details) || !Array.isArray(events)) {
    return { error: "Tệp trống hoặc sai cấu trúc. Hãy kiểm tra bản sao lưu." };
  }

  const filled = (v: unknown) => typeof v === "string" && !!v.trim();
  const unique = (ids: string[]) =>
    new Set(ids.map(id => isUuid(id) ? id.toLowerCase() : id)).size === ids.length;
  if (persons.some(p => !filled(p?.id) || !filled(p.full_name) ||
      !["male", "female", "other"].includes(p.gender)) ||
      !unique(persons.map(p => p.id))) {
    return { error: "Hồ sơ thiếu tên, sai giới tính hoặc thiếu hay trùng mã." };
  }
  const ids = new Set(persons.map(p => p.id));
  if (relationships.some(r => !ids.has(r?.person_a) || !ids.has(r.person_b) ||
      r.person_a === r.person_b || (r.id !== undefined && !filled(r.id)) ||
      !["marriage", "biological_child", "adopted_child"].includes(r.type)) ||
      !unique(relationships.flatMap(r => r.id ? [r.id] : [])) ||
      !unique(relationships.map(r => JSON.stringify([r.person_a, r.person_b, r.type])))) {
    return { error: "Quan hệ bị trùng, sai loại, tự nối hoặc trỏ đến người không có trong tệp." };
  }
  if (details.some(d => !ids.has(d?.person_id)) || !unique(details.map(d => d.person_id))) {
    return { error: "Thông tin riêng bị trùng hoặc thiếu người tương ứng." };
  }
  if (events.some(e => !filled(e?.id) || !filled(e.name) || !filled(e.event_date)) ||
      !unique(events.map(e => e.id))) {
    return { error: "Việc họ bị trùng mã hoặc thiếu mã, tên hay ngày." };
  }

  const normalized = remapImportPayloadIds(importPayload);
  const payload = {
    persons: (suyThuTu
      ? inferBirthOrdersFromRelationshipOrder(normalized.persons, normalized.relationships)
      : normalized.persons
    ).map(sanitizePerson),
    relationships: normalized.relationships.map(sanitizeRelationship),
    person_details_private: normalized.person_details_private.map(
      ({ person_id, phone_number, occupation, current_residence }) =>
        ({ person_id, phone_number, occupation, current_residence }),
    ),
    custom_events: normalized.custom_events.map(sanitizeCustomEvent),
  };
  const { data: imported, error } = await supabase.rpc("import_gia_pha", { payload });
  if (error?.code === "PGRST202") {
    return { error: "Chưa thể phục hồi. Dữ liệu vẫn nguyên. Hãy nhờ người phụ trách kỹ thuật kiểm tra." };
  }
  if (error || !imported) {
    return { error: "Chưa xác nhận được kết quả phục hồi. Hãy kiểm tra dữ liệu và tệp sao lưu trước khi thử lại." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/members");
  revalidatePath("/dashboard/data");
  return { success: true, imported };
}
