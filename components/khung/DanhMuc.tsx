"use client";
import { useUser } from "../UserProvider";
import Link from "next/link";
import { usePathname } from "next/navigation";

const muc = [
  [
    "/dashboard",
    "Trang chủ",
    "Trang chủ",
    <g key="">
      <path d="M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-6h4v6" />
    </g>,
  ],
  [
    "/dashboard/members",
    "Cây gia phả",
    "Cây",
    <g key="/members">
      <circle cx="12" cy="5" r="2.5" />
      <circle cx="5" cy="19" r="2.5" />
      <circle cx="19" cy="19" r="2.5" />
      <path d="M12 7.5V12M5 16.5V12h14v4.5" />
    </g>,
  ],
  [
    "/dashboard/events",
    "Lịch họ",
    "Lịch họ",
    <g key="/events">
      <rect x="4" y="5" width="16" height="15" rx="3" />
      <path d="M4 10h16M8.5 3v4M15.5 3v4" />
    </g>,
  ],
  [
    "/dashboard/kinship",
    "Xưng hô",
    "Xưng hô",
    <g key="/kinship">
      <path d="M4 5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3.5V14H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM20 10v7.5a1 1 0 0 1-1 1h-.5V21L15 18.5h-4" />
    </g>,
  ],
  [
    "/dashboard/gallery",
    "Ảnh gia đình",
    "Ảnh",
    <g key="/gallery">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="m4 17 5-4 3.5 3 3-2.500L20 17" />
    </g>,
  ],
] as const;
export default function DanhMuc() {
  const { profile } = useUser();
  const path = usePathname();
  return (
    <nav className="muc" aria-label="Danh mục chính">
      {muc.map(([href, label, short, icon]) => {
        if (!profile?.is_active && href === "/dashboard/gallery") return null;
        const active =
          path === href ||
          (href !== "/dashboard" && path.startsWith(href + "/"));
        return (
          <Link
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {icon}
            </svg>
            <span className="dai">{label}</span>
            <span className="gon">{short}</span>
          </Link>
        );
      })}
    </nav>
  );
}
