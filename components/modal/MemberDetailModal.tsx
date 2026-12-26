"use client";

import HopThoai from "../chung/HopThoai";
import CuonThu from "@/components/pha-he/CuonThu";
import { prepare } from "@/components/pha-he/chuyenDongCuonThu";

import MemberForm from "@/components/MemberForm";
import { Person, Relationship } from "@/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useEffect, useState, useRef } from "react";
import { useMemberListView } from "@/context/MemberListContext";
import { useUser } from "@/components/UserProvider";

export default function MemberDetailModal({
  persons,
  relationships,
  fetchFullPerson = false,
}: {
  persons?: Person[];
  relationships?: Relationship[];
  fetchFullPerson?: boolean;
}) {
  const {
    memberModalId: memberId,
    setMemberModalId,
    showCreateMember,
    setShowCreateMember,
  } = useMemberListView();
  const { isAdmin, isEditor: canEdit } = useUser();
  const router = useRouter();

  const [editing, setEditing] = useState<Person | null>(null);
  const [fresh, refreshData] = useState<string | null>(null);
  const [held, hold] = useState(false);
  const formInitialData = canEdit && editing?.id === memberId ? editing : null;
  const isEditing = !!formInitialData;
  const formOpen = isEditing || (canEdit && showCreateMember);
  if (memberId && !held) hold(true);
  if (editing && !isEditing) {
    setEditing(null);
    if (!memberId) hold(false);
  }
  const active = held || formOpen;
  const session = useRef(false);
  const backing = useRef(false);
  const openerRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!active) {
      session.current = false;
      return;
    }
    const before = openerRef.current ?? document.activeElement;
    return () => {
      openerRef.current = null;
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [active]);
  // HopThoai tự khóa cuộn. Chuyển quyền khóa trong cùng lượt chạy hiệu ứng.
  const scrollOpen = held && !formOpen;
  useEffect(() => {
    if (!scrollOpen) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, [scrollOpen]);
  // Context thay URL tại chỗ. Giữ một mốc phía trước cho Back, kể cả khi mở từ liên kết.
  useLayoutEffect(() => {
    backing.current = false;
    if (!memberId) return;
    if (session.current || history.state?.cuonThu) {
      session.current = true;
      if (!history.state?.cuonThu)
        history.replaceState({ cuonThu: true }, "", location.href);
      return;
    }
    session.current = true;
    const url = new URL(location.href);
    const original = url.href;
    url.searchParams.delete("memberModalId");
    history.replaceState(null, "", url);
    history.pushState({ cuonThu: true }, "", original);
  }, [memberId]);
  useEffect(() => {
    if (!persons || fetchFullPerson || !("requestIdleCallback" in window))
      return;
    const token = requestIdleCallback(() => {
      void prepare();
    });
    return () => cancelIdleCallback(token);
  }, [persons, fetchFullPerson]);
  function dismiss() {
    if (!memberId || !history.state?.cuonThu) {
      setMemberModalId(null);
      return;
    }
    if (!backing.current) {
      backing.current = true;
      history.back();
    }
  }
  /** Đang ở trang gia phả thì đổi tại chỗ, không tải lại. Giữ chế độ ảnh; bỏ bộ lọc để thấy người đó giữa gia đình. */
  function xemTrenCay(href: string) {
    const to = new URL(href, location.origin);
    if (location.pathname !== to.pathname) {
      setMemberModalId(null);
      router.replace(href);
      return;
    }
    const now = new URLSearchParams(location.search);
    if (now.get("anh")) to.searchParams.set("anh", "1");
    // "Đời 6" ở Danh sách là đúng một đời, khác nghĩa với cây.
    const doi = now.get("doi");
    if (doi && now.get("view") !== "list") to.searchParams.set("doi", doi);
    history.replaceState(null, "", to);
    window.dispatchEvent(new Event("xem-tren-cay"));
  }
  function closeModal() {
    if (memberId && history.state?.cuonThu) {
      dismiss();
      return;
    }
    setMemberModalId(null);
    setShowCreateMember(false);
    setEditing(null);
    hold(false);
  }
  function back() {
    refreshData(memberId);
    setEditing(null);
  }
  function handleEditSuccess() {
    back();
    router.refresh();
  }
  function handleCreateSuccess(id: string) {
    setShowCreateMember(false);
    refreshData(id);
    setMemberModalId(id);
    router.refresh();
  }
  if (held && !formOpen)
    return (
      <CuonThu
        dismiss={dismiss}
        openerRef={openerRef}
        source={{
          persons,
          relationships,
          fetchFullPerson,
          reload: memberId === fresh,
        }}
        done={(next) => {
          if (next && typeof next !== "string") {
            setEditing(next);
            return;
          }
          hold(false);
          if (typeof next === "string") xemTrenCay(next);
        }}
      />
    );
  if (!formOpen) return null;
  return (
    <HopThoai
      rong="60rem"
      ten={isEditing ? "Sửa hồ sơ" : "Thêm người"}
      dong={closeModal}
    >
      {formInitialData ? (
        <>
          <div className="flex flex-wrap justify-between gap-2 mb-4">
            <button type="button" className="nut px-3" onClick={back}>
              Quay lại
            </button>
            <Link className="nut px-3" href={`/dashboard/members/${memberId}`}>
              Sửa quan hệ
            </Link>
          </div>
          <MemberForm
            initialData={formInitialData}
            isEditing
            isAdmin={isAdmin}
            onSuccess={handleEditSuccess}
            onCancel={back}
          />
        </>
      ) : (
        <MemberForm
          isAdmin={isAdmin}
          onSuccess={handleCreateSuccess}
          onCancel={closeModal}
        />
      )}
    </HopThoai>
  );
}
