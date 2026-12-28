import type { Person, Relationship } from "@/types";

/** Bỏ riêng cụm "Con nuôi" khỏi ghi chú, giữ phần còn lại. */
function boConNuoi(note: string) {
  return note
    .replace(/[^.;\n]*(?:cha|bố|mẹ)\s+nuôi\s*(?:là|:|của|tên|ông|bà)[^.;\n]*[.;]?/giu, " ")
    .replace(/[^.;\n]*(?:[Cc]ha|[Bb]ố|[Mm]ẹ)\s+nuôi\s+\p{Lu}[^.;\n]*[.;]?/gu, " ")
    .replace(/[^.;\n]*nhận\s+nuôi[^.;\n]*[.;]?/giu, " ")
    .replace(/[\s(,;.–-]*con\s+nuôi[\s),;.–-]*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Người xem thường không nhận thông tin con nuôi: lọc ở máy chủ, trước khi gửi xuống trình duyệt. */
export function choNguoiXem<
  P extends Pick<Person, "note">,
  R extends Pick<Relationship, "type"> & { note?: string | null },
>(
  persons: P[],
  relationships: R[],
  canEdit: boolean,
): { persons: P[]; relationships: R[] } {
  if (canEdit) return { persons, relationships };
  return {
    persons: persons.map((p) => {
      const note = p.note?.normalize("NFC");
      return note && /(?:con|cha|bố|mẹ|nhận)\s+nuôi/i.test(note)
        ? { ...p, note: boConNuoi(note) }
        : p;
    }),
    relationships: relationships.map((r) => ({
      ...r,
      type: r.type === "adopted_child" ? ("biological_child" as const) : r.type,
      ...(r.note && /nuôi/i.test(r.note.normalize("NFC")) ? { note: null } : null),
    })),
  };
}
