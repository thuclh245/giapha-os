import { daMat } from "@/utils/deceased";
import { useRef, useState } from "react";
import type { Person } from "@/types";
import s from "./tree.module.css";

export default function Supplement({ person: p }: { person: Person }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");
  const missing = [
    !(p.birth_day && p.birth_month && p.birth_year) && "ngày sinh",
    !p.avatar_url && "ảnh",
    daMat(p) &&
      !(p.death_day && p.death_month && p.death_year) &&
      "ngày mất dương lịch",
    daMat(p) && !(p.death_lunar_day && p.death_lunar_month) && "ngày giỗ",
  ].filter(Boolean);
  if (!missing.length) return null;
  const message =
    "Xin bổ sung thông tin của " +
    p.full_name +
    "\n" +
    missing.map((item) => item + ": ").join("\n");
  return (
    <div className="mt-6">
      <p>Còn thiếu {missing.join(", ")}.</p>
      <button
        className="nut mt-2"
        onClick={() => {
          setStatus("");
          dialog.current?.showModal();
        }}
      >
        Báo bổ sung
      </button>
      <dialog
        ref={dialog}
        aria-label="Báo bổ sung"
        className={s.dialog}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <form method="dialog">
          <h2>Báo bổ sung</h2>
          <p>Chép lời nhắn để gửi cho người quản lý trong họ.</p>
          <textarea
            ref={area}
            aria-label="Lời nhắn"
            defaultValue={message}
            rows={6}
          />
          <button
            type="button"
            className="nut"
            onClick={async () => {
              if (!area.current) return;
              try {
                await navigator.clipboard.writeText(area.current.value);
                setStatus("Đã sao chép lời nhắn.");
              } catch {
                area.current?.select();
                setStatus("Hãy sao chép phần đã chọn.");
              }
            }}
          >
            Sao chép
          </button>{" "}
          <button className="nut">Đóng</button>
          <p role="status">{status}</p>
        </form>
      </dialog>
    </div>
  );
}
