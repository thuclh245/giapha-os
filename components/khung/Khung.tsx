"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

export default function Khung({
  dau,
  cuoi,
  children,
}: {
  dau: ReactNode;
  cuoi: ReactNode;
  children: ReactNode;
}) {
  const path = usePathname();
  const chieu =
    useSearchParams().has("chieu") || path === "/dashboard/trinh-chieu";
  // Trang trưng bày vừa một màn hình, không thêm dòng chân trang bắt phải cuộn.
  const trungBay =
    /^\/dashboard(\/events|\/members(\/(?!new)[^/]+)?|\/kinship|\/stats|\/gallery)?$/.test(path);
  return (
    <div className="khung-gia-pha min-h-screen flex flex-col font-sans">
      {!chieu && dau}
      {children}
      {!chieu && !trungBay && cuoi}
    </div>
  );
}
