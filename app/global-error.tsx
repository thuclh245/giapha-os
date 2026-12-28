"use client";

import ThongBao from "@/components/chung/ThongBao";
import "./globals.css";

export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="vi">
      <body>
        <ThongBao ten="Trang chưa mở được" tranh="ngoai">
          <button className="nut chinh" onClick={retry}>
            Thử lại
          </button>
          <a className="nut" href="/dashboard">
            Về trang chủ
          </a>
        </ThongBao>
      </body>
    </html>
  );
}
