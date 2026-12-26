"use client";

import Link from "next/link";
import ThongBao from "@/components/chung/ThongBao";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <ThongBao ten="Trang chưa mở được" tranh="ngoai">
      <button className="nut chinh" onClick={reset}>
        Thử lại
      </button>
      <Link className="nut" href="/">
        Về trang chủ
      </Link>
    </ThongBao>
  );
}
