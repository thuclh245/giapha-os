import type { Person } from "@/types";
import Image from "next/image";
import { useState } from "react";
import s from "./tree.module.css";
export default function Portrait({ person: p }: { person: Person }) {
  const [failed, fail] = useState("");
  if (!p.avatar_url?.trim() || failed === p.avatar_url) return null;
  return (
    <span aria-hidden className={s.avatar}>
      <Image
        unoptimized
        width={160}
        height={160}
        src={p.avatar_url}
        alt=""
        onError={() => fail(p.avatar_url!)}
      />
    </span>
  );
}
