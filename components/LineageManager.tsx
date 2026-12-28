"use client";

import { Person, Relationship } from "@/types";
import { createClient } from "@/utils/supabase/client";
import { canXem, luuThuBac, tinhThuBac } from "@/utils/thu-bac";
import TrangViec from "./chung/TrangViec";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

function lech(persons: Person[], relationships: Relationship[]) {
  try {
    const right = tinhThuBac(persons, relationships);
    return persons
      .map((p) => ({ p, moi: right.get(p.id)! }))
      .filter(
        ({ p, moi }) =>
          moi.generation !== p.generation ||
          moi.birth_order !== p.birth_order ||
          moi.is_in_law !== p.is_in_law,
      );
  } catch {
    return null;
  }
}

/** Mở trang là tự kiểm. Chỉ đổi hồ sơ khi bấm Cập nhật. */
export default function LineageManager({
  persons,
  relationships,
}: {
  persons: Person[];
  relationships: Relationship[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changes = lech(persons, relationships);
  const doubts = canXem(persons, relationships);

  const handleApply = async () => {
    if (!changes?.length || applying) return;
    setApplying(true);
    setError(null);
    setMessage(null);
    try {
      await luuThuBac(
        supabase,
        // Chỉ gửi cột bị lệch để không ghi đè chỗ người khác vừa sửa.
        changes.map(({ p, moi }) => ({
          id: p.id,
          ...Object.fromEntries(
            Object.entries(moi).filter(([key, value]) => p[key as keyof typeof moi] !== value),
          ),
        })),
      );
      setMessage(`Đã cập nhật ${changes.length} hồ sơ.`);
    } catch {
      setError("Chưa cập nhật đủ, một phần có thể đã lưu. Hãy bấm lại.");
    } finally {
      setApplying(false);
      router.refresh();
    }
  };

  return (
    <TrangViec
      ten="Kiểm tra gia phả"
      nut={
        !!changes?.length && (
          <button
            className="nut chinh"
            disabled={applying}
            onClick={handleApply}
          >
            {applying ? "Đang cập nhật…" : `Cập nhật ${changes.length} hồ sơ`}
          </button>
        )
      }
    >
      {error && (
        <p role="alert" className="loi mb-4">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mb-4">
          {message}
        </p>
      )}
      <section className="mb-8">
        <h2 className="tieu-muc">Đời, thứ tự và dâu rể</h2>
        {!changes ? (
          <p className="loi">
            Có quan hệ cha mẹ bị nối vòng nên chưa tính được đời. Hãy kiểm tra
            lại quan hệ vừa thêm.
          </p>
        ) : !changes.length ? (
          <p>Cả {persons.length} hồ sơ đều khớp với quan hệ.</p>
        ) : (
          <table className="bang-lua max-lg:block lg:rounded-3xl lg:overflow-hidden lg:border-separate lg:border-spacing-0 lg:bg-(--lua-the)">
            <thead className="max-lg:sr-only">
              <tr>
                <th>Họ tên</th>
                <th>Đời</th>
                <th>Con thứ</th>
                <th>Dâu rể</th>
              </tr>
            </thead>
            <tbody className="max-lg:grid max-lg:grid-cols-1 max-lg:gap-4">
              {changes.map(({ p, moi }) => {
                const role =
                  p.gender === "male"
                    ? "Rể"
                    : p.gender === "female"
                      ? "Dâu"
                      : "Dâu/rể";
                return (
                  <tr
                    key={p.id}
                    className="the-lua lg:border-0 lg:bg-transparent lg:p-0 max-lg:block max-lg:min-w-0 max-lg:[&>td]:flex max-lg:[&>td]:justify-between max-lg:[&>td]:gap-2 max-lg:[&>td]:px-0 max-lg:[&>td]:py-2"
                  >
                    <td className="font-(family-name:--serif) font-bold wrap-anywhere max-lg:border-t-0 lg:max-w-xs">
                      {p.full_name}
                    </td>
                    <ThayDoi ten="Đời" cu={p.generation} moi={moi.generation} />
                    <ThayDoi
                      ten="Con thứ"
                      cu={p.birth_order}
                      moi={moi.birth_order}
                    />
                    <ThayDoi
                      ten="Dâu rể"
                      cu={p.is_in_law ? role : "Người trong họ"}
                      moi={moi.is_in_law ? role : "Người trong họ"}
                    />
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <section>
        <h2 className="tieu-muc">
          Cần xem lại{doubts.length > 0 && ` (${doubts.length})`}
        </h2>
        {!doubts.length ? (
          <p>Không thấy chỗ nào đáng ngờ.</p>
        ) : (
          <ul className="the-lua divide-y divide-(--lua-vien)">
            {doubts.map((d, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span className="min-w-0 flex-1 basis-60 wrap-anywhere">
                  <b className="block font-(family-name:--serif)">{d.ten}</b>
                  {d.ly}
                </span>
                <Link
                  className="nut"
                  href={`/dashboard/members/${d.id}${d.sua ? "/edit" : ""}`}
                  aria-label={`${d.sua ? "Sửa" : "Xem"} ${d.ten}`}
                >
                  {d.sua ? "Sửa" : "Xem"}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </TrangViec>
  );
}

function ThayDoi({
  ten,
  cu,
  moi,
}: {
  ten: string;
  cu: string | number | null;
  moi: string | number | null;
}) {
  return (
    <td>
      <span className="lg:hidden" aria-hidden>
        {ten}
      </span>
      <span>
        {cu ?? "—"}
        {cu !== moi && (
          <strong className="text-(--son)"> → {moi ?? "—"}</strong>
        )}
      </span>
    </td>
  );
}
