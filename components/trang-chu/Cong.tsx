import Footer from "@/components/Footer";
import Link from "next/link";
import config from "@/app/config";
import s from "./Cong.module.css";
export default function Cong({
  about = false,
  children,
}: {
  about?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`khung-gia-pha ${s.gate}`}>
      <header>
        <nav aria-label="Điều hướng chính">
          <Link href="/">{config.siteName}</Link>
          {about ? (
            <Link href="/login">Đăng nhập</Link>
          ) : (
            <Link href="/about">Giới thiệu</Link>
          )}
        </nav>
      </header>
      <main className={about ? s.about : undefined}>{children}</main>
      {!about && <Footer className={s.credit} />}
    </div>
  );
}
