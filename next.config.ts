import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ẩn dấu chữ N của chế độ xem thử, vì nó đè lên nút và màn tivi.
  devIndicators: false,
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
};

export default nextConfig;
