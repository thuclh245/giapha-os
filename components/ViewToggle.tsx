"use client";
import { Download, UserPlus } from "lucide-react";
import { useMemberListView } from "@/context/MemberListContext";

import s from "./pha-he/tree.module.css";
export type ViewMode = "hall" | "list" | "tree" | "mindmap" | "bubble";
export default function ViewToggle({
  canEdit,
  children,
  save,
  busy,
}: {
  canEdit: boolean;
  children?: React.ReactNode;
  save?: () => void;
  busy?: boolean;
}) {
  const { view, setShowCreateMember } = useMemberListView();
  function switchTo(next: "hall" | "list") {
    if ((view === "list") === (next === "list")) return;
    const url = new URL(window.location.href);
    url.searchParams.set("view", next);
    window.history.pushState(null, "", url);
  }
  return (
    <div className={s.bar}>
      <div className={s.tabs}>
        <button aria-pressed={view !== "list"} onClick={() => switchTo("hall")}>
          Sơ đồ
        </button>
        <button aria-pressed={view === "list"} onClick={() => switchTo("list")}>
          Danh sách
        </button>
      </div>
      {children}
      {(save || canEdit) && (
        <div className={s.actions}>
          {save && (
            <button
              title="Lưu ảnh"
              aria-label="Lưu ảnh"
              disabled={busy}
              onClick={save}
            >
              <Download size={18} />
              <span>{busy ? "Đang lưu…" : "Lưu ảnh"}</span>
            </button>
          )}
          {canEdit && (
            <button
              title="Thêm người"
              aria-label="Thêm người"
              onClick={() => setShowCreateMember(true)}
            >
              <UserPlus size={18} />
              <span>Thêm người</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
