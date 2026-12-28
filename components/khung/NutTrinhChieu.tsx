"use client";
import Link from "next/link";

/** Mở toàn màn hình ngay lúc bấm, vì trên màn trình chiếu không có nút nào. */
export default function NutTrinhChieu() {
  return (
    <Link
      href="/dashboard/trinh-chieu"
      className="nut max-[1000px]:hidden!"
      title="Lịch và gia phả tự đổi nhau, dành cho tivi. Bấm Esc để thoát."
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        document.documentElement.requestFullscreen?.().catch(() => {});
      }}
    >
      Trình chiếu
    </Link>
  );
}
