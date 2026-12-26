"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const muc = [
  ["/dashboard/users", "Tài khoản"],
  ["/dashboard/lineage", "Đời và thứ bậc"],
  ["/dashboard/data", "Sao lưu"],
] as const;

/** Ba trang của quản trị viên nằm chung một chỗ, chuyển qua lại bằng thanh này. */
export default function MucQuanLy() {
  const path = usePathname();
  if (!muc.some(([href]) => href === path)) return null;
  return (
    <nav className="muc-quan-ly" aria-label="Quản lý">
      {muc.map(([href, ten]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
        >
          {ten}
        </Link>
      ))}
    </nav>
  );
}
