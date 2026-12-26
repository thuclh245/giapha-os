import Link from "next/link";
import TrangViec from "@/components/chung/TrangViec";
import { KhoiMa } from "../setup/CopyButton";

const mau = `NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=your_supabase_anon_key`;

export default function MissingDBConfigPage() {
  return (
    <div className="khung-gia-pha flex min-h-svh">
      <TrangViec hep ten="Chưa kết nối cơ sở dữ liệu" ve={["/", "Trang chủ"]}>
        <section className="the-lua">
          <h2 className="tieu-muc">Kết nối Supabase</h2>
          <ol className="list-decimal pl-6 space-y-3">
            <li>
              Đăng nhập vào{" "}
              <a
                href="https://supabase.com/dashboard/project/_/settings/api"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block py-3 underline text-(--son)"
              >
                Supabase
              </a>
              .
            </li>
            <li>
              Lấy địa chỉ dự án và khóa công khai <code>anon</code>.
            </li>
            <li>
              Tạo tệp <code>.env.local</code> ở thư mục gốc của dự án.
            </li>
            <li>
              Dán mẫu sau vào tệp rồi điền địa chỉ và khóa vừa lấy vào sau dấu
              bằng ở từng dòng.
              <KhoiMa content={mau} />
            </li>
            <li>
              Khởi động lại máy chủ bằng <code>npm run dev</code> hoặc{" "}
              <code>bun dev</code>.
            </li>
          </ol>
          <Link className="nut mt-6" href="/">
            Tải lại trang
          </Link>
        </section>
      </TrangViec>
    </div>
  );
}
