import Image from "next/image";
import Footer from "@/components/Footer";
import Link from "next/link";
import s from "./trang-chu/Cong.module.css";
export default function LandingHero({ siteName }: { siteName: string }) {
  const title = siteName.trim().replace(/^gia phả\s+(?=họ\s)/iu, "");
  return (
    <div className={`khung-gia-pha ${s.landing}`}>
      <main>
        <h1>
          {/^họ lê huy$/iu.test(title) ? (
            // Chữ viết tay riêng của dòng họ. Họ khác thì dùng chữ thường.
            <Image
              src="/giao-dien/trang-chu/ho-le-huy.webp"
              alt="Họ Lê Huy"
              width={1200}
              height={355}
              priority
              unoptimized
            />
          ) : (
            title.charAt(0).toLocaleUpperCase("vi") + title.slice(1)
          )}
        </h1>
        <Link className="nut chinh" href="/dashboard">
          Vào gia phả
        </Link>
      </main>
      <Footer className={s.credit} />
    </div>
  );
}
