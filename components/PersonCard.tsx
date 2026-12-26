"use client";
import { memo } from "react";
import { useMemberListView } from "@/context/MemberListContext";
import type { Person } from "@/types";
import ChanDung from "./chung/ChanDung";
import s from "./danh-sach/ds.module.css";

export default memo(function PersonCard({
  person,
  info,
}: {
  person: Person;
  info: string;
}) {
  const { setMemberModalId } = useMemberListView();
  return (
    <button
      type="button"
      className={s.nguoi}
      data-nu={person.gender === "female"}
      onClick={() => setMemberModalId(person.id)}
    >
      <ChanDung person={person} />
      <b>{person.full_name.trim() || "Chưa rõ tên"}</b>
      <span>{info}</span>
    </button>
  );
});
