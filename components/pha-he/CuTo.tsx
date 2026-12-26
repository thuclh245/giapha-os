"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Person } from "@/types";
import { useUser } from "../UserProvider";
import s from "./tree.module.css";

const NOTE = "Cụ tổ chung của các chi";

/** Ông tổ, bà tổ giữa từ đường. Chưa có tên thì để trống, không tự đặt. */
export default function CuTo({
  founders,
  heads,
  dialog,
}: {
  founders: Person[];
  heads: Person[];
  dialog: React.RefObject<HTMLDialogElement | null>;
}) {
  const { supabase } = useUser();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const spots = [
    { title: "Ông tổ", person: founders.find((p) => p.gender !== "female") },
    { title: "Bà tổ", person: founders.find((p) => p.gender === "female") },
  ];

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const rows = [
      { name: text("ong"), gender: "male", known: spots[0].person },
      { name: text("ba"), gender: "female", known: spots[1].person },
    ].filter((r) => r.name && !r.known);
    if (!rows.length) return setError("Hãy ghi ít nhất một tên.");
    setBusy(true);
    setError("");
    const made: string[] = [];
    try {
      for (const { name, gender } of rows) {
        const { data, error } = await supabase
          .from("persons")
          .insert({
            full_name: name,
            gender,
            is_deceased: true,
            note: [NOTE, text("ghi-chu")].filter(Boolean).join(". "),
          })
          .select("id")
          .single();
        if (error || !data) throw error;
        made.push(data.id);
      }
      const known = founders.map((p) => p.id);
      const pair = [...known, ...made];
      const links = made.flatMap((id) =>
        heads.map((h) => ({
          person_a: id,
          person_b: h.id,
          type: "biological_child",
        })),
      );
      if (pair.length === 2)
        links.push({ person_a: pair[0], person_b: pair[1], type: "marriage" });
      const { error } = await supabase.from("relationships").insert(links);
      if (error) throw error;
      dialog.current?.close();
      router.refresh();
    } catch {
      // Xóa người vừa tạo thì quan hệ của họ cũng mất theo, bấm lại không sinh trùng.
      const undo = made.length
        ? await supabase.from("persons").delete().in("id", made)
        : { error: null };
      setError(
        undo.error
          ? "Chưa lưu xong và chưa gỡ được phần vừa ghi. Hãy xem lại trong Danh sách."
          : "Chưa lưu được. Chưa có gì thay đổi, xin thử lại.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={s.founderForm}
      aria-labelledby="cu-to"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <form onSubmit={save}>
        <h2 id="cu-to">Ghi tên ông tổ, bà tổ</h2>
        <p>
          Hai cụ là cha mẹ chung của {heads.length} cụ đứng đầu chi. Chưa rõ tên
          cụ nào thì để trống.
        </p>
        {spots.map(
          ({ title, person }, i) =>
            !person && (
              <label key={title}>
                {title}
                <input name={i ? "ba" : "ong"} autoComplete="off" />
              </label>
            ),
        )}
        <label>
          Ghi chú
          <input name="ghi-chu" autoComplete="off" />
        </label>
        {error && <p role="alert">{error}</p>}
        <div>
          <button
            type="button"
            className="nut"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Hủy
          </button>
          <button className="nut chinh" disabled={busy}>
            {busy ? "Đang ghi…" : "Ghi lại"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
