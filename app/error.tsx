"use client";

import Link from "next/link";
import ThongBao from "@/components/chung/ThongBao";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <ThongBao ten="Trang chưa mở được" tranh="ngoai">
      <button className="nut chinh" onClick={retry}>
        Thử lại
      </button>
      <Link className="nut" href="/dashboard">
        Về trang chủ
      </Link>
    </ThongBao>
  );
}
