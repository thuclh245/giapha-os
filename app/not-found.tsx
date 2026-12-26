import Link from "next/link";
import ThongBao from "@/components/chung/ThongBao";

export default function NotFound() {
  return (
    <ThongBao ten="Không tìm thấy trang này" tranh="lang">
      <Link className="nut chinh" href="/">
        Về trang chủ
      </Link>
    </ThongBao>
  );
}
