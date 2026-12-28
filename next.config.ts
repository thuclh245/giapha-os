import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const nextConfig: NextConfig = {
  // Ẩn dấu chữ N của chế độ xem thử, vì nó đè lên nút và màn tivi.
  devIndicators: false,
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  outputFileTracingExcludes: {
    "/*": ["./scripts/xem-thu/**", "./data/**", "./docs/**"],
  },
  // Tệp phục hồi cả họ lớn hơn mức mặc định 1 MB. Vercel nhận tối đa 4,5 MB.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/:area(dashboard|login)/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

// Chỉ kiểm tra loại khóa cũ để tránh đóng gói nhầm service_role vào mã trình duyệt.
function publicKey(key = "") {
  if (key.startsWith("sb_publishable_"))
    return key !== "sb_publishable_xem_thu" && /^sb_publishable_[\w-]+$/.test(key);
  try {
    const parts = key.split(".");
    if (parts.length !== 3) return false;
    const payload = Buffer.from(parts[1], "base64url");
    return JSON.parse(payload.toString()).role === "anon";
  } catch {
    return false;
  }
}

export default function config(phase: string): NextConfig {
  if (phase !== PHASE_PRODUCTION_BUILD) return nextConfig;

  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (
    url?.protocol !== "https:" ||
    url.username ||
    url.password ||
    ["your-project.supabase.co", "localhost", "[::1]"].includes(url.hostname) ||
    url.hostname.startsWith("127.") ||
    !publicKey(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY)
  )
    throw new Error("Kiểm tra địa chỉ HTTPS và khóa công khai Supabase.");
  if (
    process.env.XEM_THU ||
    process.env.EXAMPLE_EMAIL ||
    process.env.EXAMPLE_PASSWORD
  )
    throw new Error("Gỡ cấu hình xem thử trước khi triển khai.");

  // Trang đăng nhập đọc các biến này cả khi chạy máy chủ.
  return { ...nextConfig, env: { EXAMPLE_EMAIL: "", EXAMPLE_PASSWORD: "" } };
}
