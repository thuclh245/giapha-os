import type { ReactNode } from "react";

/** Trang chỉ có một câu và một nút: 404, lỗi, chờ duyệt. Tranh phủ kín trang. */
export default function ThongBao({
  ten,
  tranh,
  children,
}: {
  ten: string;
  tranh: "cong" | "lang" | "ngoai";
  children: ReactNode;
}) {
  return (
    <main
      className="khung-gia-pha thong-bao"
      style={{
        backgroundImage: `linear-gradient(color-mix(in srgb, var(--lua-nen) 72%, transparent), color-mix(in srgb, var(--lua-nen) 72%, transparent)), url(/giao-dien/trang-chu/${tranh}.webp)`,
      }}
    >
      <h1>{ten}</h1>
      <div>{children}</div>
    </main>
  );
}
