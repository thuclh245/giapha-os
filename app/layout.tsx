import type { Metadata } from "next";
import { Charm, Inter, Playfair_Display } from "next/font/google";
import config from "./config";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--sans",
});
const playfair = Playfair_Display({
  subsets: ["latin", "vietnamese"],
  variable: "--serif",
});
/** Chữ bút lông, chỉ dùng cho tên gia phả. */
const charm = Charm({
  weight: "700",
  subsets: ["latin", "vietnamese"],
  variable: "--thu-phap",
});
export const metadata: Metadata = {
  title: config.siteName,
  description: "Tra cứu phả hệ, xem lịch họ và tìm cách xưng hô.",
  robots: { index: false, follow: false },
  openGraph: {
    title: config.siteName,
    locale: "vi_VN",
    images: ["/android-chrome-512x512.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body
        className={`${inter.variable} ${playfair.variable} ${charm.variable} font-sans antialiased relative`}
      >
        {children}
      </body>
    </html>
  );
}
