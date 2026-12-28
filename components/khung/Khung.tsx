"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

export default function Khung({
  dau,
  children,
}: {
  dau: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const chieu =
    useSearchParams().has("chieu") || path === "/dashboard/trinh-chieu";
  return (
    <div className="khung-gia-pha min-h-screen flex flex-col font-sans">
      {!chieu && dau}
      {children}
    </div>
  );
}
