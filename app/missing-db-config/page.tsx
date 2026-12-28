import TrangViec from "@/components/chung/TrangViec";
import { KhoiMa } from "../setup/CopyButton";

const mau = `NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=`;

export default function MissingDBConfigPage() {
  return (
    <div className="khung-gia-pha flex min-h-svh">
      <TrangViec hep ten="Chưa kết nối cơ sở dữ liệu">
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
              Dán mẫu vào tệp. Điền địa chỉ và khóa sau dấu bằng ở từng dòng.
              <KhoiMa content={mau} />
            </li>
            <li>
              Khởi động lại máy chủ bằng <code>npm run dev</code> hoặc{" "}
              <code>bun dev</code>.
            </li>
          </ol>
          <form action="/">
            <button className="nut mt-6">
              Tải lại trang
            </button>
          </form>
        </section>
      </TrangViec>
    </div>
  );
}
