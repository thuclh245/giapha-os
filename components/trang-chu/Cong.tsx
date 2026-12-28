import Footer from "@/components/Footer";
import Link from "next/link";
import config from "@/app/config";
import s from "./Cong.module.css";
export default function Cong({ children }: { children: React.ReactNode }) {
  return (
    <div className={`khung-gia-pha ${s.gate}`}>
      <header>
        <nav aria-label="Điều hướng chính">
          <Link className="hieu" href="/">{config.siteName}</Link>
        </nav>
      </header>
      <main>{children}</main>
      <Footer className={s.credit} />
    </div>
  );
}
