import Footer from "@/components/Footer";
import Link from "next/link";
import s from "./trang-chu/Cong.module.css";
export default function LandingHero({ siteName }: { siteName: string }) {
  const title = siteName.trim().replace(/^(gia phả)\s+/iu, "$1\n");
  return (
    <div className={`khung-gia-pha ${s.landing}`}>
      <header>
        <Link href="/about">Giới thiệu</Link>
      </header>
      <main>
        <h1>{title}</h1>
        <Link className="nut chinh" href="/dashboard">
          Vào gia phả
        </Link>
      </main>
      <Footer className={s.credit} />
    </div>
  );
}
