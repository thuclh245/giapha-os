"use client";
import { memo, useLayoutEffect, useRef } from "react";
import { useMemberListView } from "@/context/MemberListContext";
import type { Person } from "@/types";
import ChanDung from "./chung/ChanDung";
import s from "./danh-sach/ds.module.css";

export default memo(function PersonCard({
  person,
  info,
  selected,
}: {
  selected?: boolean;
  person: Person;
  info: string;
}) {
  const { setMemberModalId } = useMemberListView();
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (selected) button.current?.scrollIntoView({ block: "center" });
  }, [selected]);
  return (
    <button
      ref={button}
      aria-current={selected || undefined}
      type="button"
      aria-label={person.full_name.trim() ? undefined : "Mở hồ sơ"}
      className={s.nguoi}
      data-nu={person.gender === "female"}
      onClick={() => setMemberModalId(person.id)}
    >
      <ChanDung person={person} />
      <b>{person.full_name.trim()}</b>
      <span>{info}</span>
    </button>
  );
});
