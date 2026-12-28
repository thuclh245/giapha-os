"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import s from "./Nha.module.css";
const plain = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
export default function TimTen({
  people,
}: {
  people: {
    name: string;
    alias: string | null;
    generation: number;
    url: string;
  }[];
}) {
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const query = plain(input);
  const matches = query
    ? people
        .filter(
          (p) =>
            plain(p.name).includes(query) ||
            plain(p.alias ?? "").includes(query),
        )
        .slice(0, 6)
    : [];
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (!open) setOpen(true);
        else if (matches.length) router.push(matches[0].url);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        const items = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>("input,a"),
        );
        if (e.key === "Escape") {
          e.preventDefault();
          items[0].focus();
          setOpen(false);
        }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          if (!open) return setOpen(true);
          items[
            (items.indexOf(e.target as HTMLElement) +
              (e.key === "ArrowUp" ? -1 : 1) +
              items.length) %
              items.length
          ].focus();
        }
      }}
    >
      <input
        type="search"
        aria-label="Tìm tên người trong họ"
        placeholder="Tìm tên người trong họ"
        autoComplete="off"
        aria-controls="goi-y"
        value={input}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setInput(e.target.value);
          setOpen(true);
        }}
      />
      <div id="goi-y" className={s.suggest} hidden={!open || !query}>
        {matches.length ? (
          matches.map((p) => (
            <Link key={p.url} href={p.url}>
              {p.name} · Đời {p.generation}
            </Link>
          ))
        ) : (
          <p>Không tìm thấy tên này.</p>
        )}
      </div>
    </form>
  );
}
