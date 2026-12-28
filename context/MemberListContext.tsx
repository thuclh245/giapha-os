"use client";

import { ViewMode } from "@/components/ViewToggle";
import { useSearchParams } from "next/navigation";
import { createContext, useContext, useState } from "react";

function resolveView(v: string | null): ViewMode {
  return v === "list" || v === "tree" || v === "mindmap" || v === "bubble"
    ? v
    : "hall";
}
interface MemberListViewState {
  memberModalId: string | null;
  setMemberModalId: (id: string | null) => void;
  showCreateMember: boolean;
  setShowCreateMember: (show: boolean) => void;
  showAvatar: boolean;
  setShowAvatar: (show: boolean) => void;
  view: ViewMode;
  setView: (view: ViewMode) => void;
  rootId: string | null;
  setRootId: (id: string | null) => void;
}

export const MemberListContext = createContext<MemberListViewState | undefined>(
  undefined,
);

export function MemberListProvider({
  children,
}: {
  children: React.ReactNode;
  initialView?: ViewMode;
  initialRootId?: string | null;
  initialShowAvatar?: boolean;
}) {
  const searchParams = useSearchParams();

  // Đọc cùng một địa chỉ khi mở liên kết, chuyển chế độ hoặc quay lại.
  const memberModalId = searchParams.get("memberModalId") || null;
  const [showCreateMember, setShowCreateMember] = useState(false);
  const showAvatar = searchParams.get("avatar") !== "hide";
  const view = resolveView(searchParams.get("view"));
  const rootId = searchParams.get("rootId") || null;

  // Sync to URL silently
  const updateModalId = (id: string | null) => {
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      if (id) {
        newUrl.searchParams.set("memberModalId", id);
      } else {
        newUrl.searchParams.delete("memberModalId");
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  };

  const updateAvatar = (show: boolean) => {
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      if (!show) {
        newUrl.searchParams.set("avatar", "hide");
      } else {
        newUrl.searchParams.delete("avatar");
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  };

  const setView = (v: ViewMode) => {
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.set("view", v);
      window.history.pushState(null, "", newUrl.toString());
    }
  };

  const setRootId = (id: string | null) => {
    if (typeof window !== "undefined") {
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete("id");
      newUrl.searchParams.delete("chi");
      if (id) {
        newUrl.searchParams.set("rootId", id);
      } else {
        newUrl.searchParams.delete("rootId");
      }
      window.history.replaceState(null, "", newUrl.toString());
    }
  };

  return (
    <MemberListContext.Provider
      value={{
        memberModalId,
        setMemberModalId: updateModalId,
        showCreateMember,
        setShowCreateMember,
        showAvatar,
        setShowAvatar: updateAvatar,
        view,
        setView,
        rootId,
        setRootId,
      }}
    >
      {children}
    </MemberListContext.Provider>
  );
}

export function useMemberListView(): MemberListViewState {
  const context = useContext(MemberListContext);
  // Return a safe no-op fallback when used outside MemberListProvider
  // (e.g., on the /dashboard/members/[id] standalone page)
  if (context === undefined) {
    return {
      memberModalId: null,
      setMemberModalId: () => {},
      showCreateMember: false,
      setShowCreateMember: () => {},
      showAvatar: true,
      setShowAvatar: () => {},
      view: "list",
      setView: () => {},
      rootId: null,
      setRootId: () => {},
    };
  }
  return context;
}
