import Link from "next/link";
import type { ReactNode } from "react";
import MucQuanLy from "../khung/MucQuanLy";

/** Khung chung cho trang biểu mẫu, quản trị và thông báo: dải tranh trên, nội dung lụa dưới. */
export default function TrangViec({
  ten,
  mota,
  ve,
  nut,
  hep,
  children,
}: {
  ten: string;
  mota?: ReactNode;
  /** Đường quay lại: [địa chỉ, chữ trên nút]. */
  ve?: [string, string];
  nut?: ReactNode;
  hep?: boolean;
  children?: ReactNode;
}) {
  return (
    <main className="trang-viec">
      <header className="dai-tranh">
        <div>
          <h1>{ten}</h1>
          {mota && <p>{mota}</p>}
        </div>
        {(ve || nut) && (
          <div className="ben-phai">
            {ve && (
              <Link className="nut" href={ve[0]}>
                {ve[1]}
              </Link>
            )}
            {nut}
          </div>
        )}
      </header>
      <MucQuanLy />
      <div className={"than-viec" + (hep ? " hep" : "")}>{children}</div>
    </main>
  );
}
