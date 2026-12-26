import type { MetadataRoute } from "next";
import config from "./config";

/** Để lưu web ra màn hình điện thoại như một ứng dụng. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: config.siteName,
    short_name: config.siteName
      .replace(/^gia phả\s+/iu, "")
      .replace(/^h/u, "H"),
    lang: "vi",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f6e9d9",
    theme_color: "#a32a22",
    icons: [
      {
        src: "/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/bieu-tuong-day.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
