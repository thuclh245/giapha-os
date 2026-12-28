"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import LogoutButton from "./LogoutButton";
import { useUser } from "./UserProvider";

export default function HeaderMenu({ count }: { count: number }) {
  const { user, profile, isAdmin } = useUser();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const menu = ref.current!;
    function close(e: MouseEvent) {
      if (!menu.contains(e.target as Node)) menu.open = false;
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    }
    function back() {
      menu.open = false;
    }
    window.addEventListener("popstate", back);
    document.addEventListener("click", close);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("popstate", back);
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details
      className="tai-khoan"
      ref={ref}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
    >
      <summary aria-label="Tài khoản" title={user?.email}>
        <span className="chu-dau">
          {Array.from(user?.email || "?")[0].toUpperCase()}
        </span>
        <span className="ten">Tài khoản</span>
      </summary>
      <div className="bang">
        {!profile?.is_active ? (
          <span>{profile ? "Đang chờ duyệt" : "Không tải được hồ sơ"}</span>
        ) : (
          profile.person_id && (
            <Link
              href="/dashboard/toi"
              onClick={() => {
                if (ref.current) ref.current.open = false;
              }}
            >
              Hồ sơ của tôi
            </Link>
          )
        )}
        {isAdmin && (
          <Link
            href="/dashboard/users"
            onClick={() => {
              if (ref.current) ref.current.open = false;
            }}
          >
            Quản lý{count > 0 && ` (${count})`}
          </Link>
        )}
        <LogoutButton />
      </div>
    </details>
  );
}
