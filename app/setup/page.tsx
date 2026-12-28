import { notFound } from "next/navigation";
import TrangViec from "@/components/chung/TrangViec";
import { promises as fs } from "fs";
import path from "path";
import { KhoiMa } from "./CopyButton";

export default async function SetupPage() {
  if (process.env.NODE_ENV === "production") notFound();
  let schemaContent = "";
  try {
    const schemaPath = path.join(process.cwd(), "docs", "schema.sql");
    schemaContent = await fs.readFile(schemaPath, "utf-8");
  } catch (error) {
    console.error("Error reading schema.sql:", error);
  }

  return (
    <div className="khung-gia-pha flex min-h-svh">
      <TrangViec hep ten="Khởi tạo cơ sở dữ liệu" ve={["/login", "Đăng nhập"]}>
        <section className="the-lua">
          <h2 className="tieu-muc">Tạo bảng trên Supabase</h2>
          {!schemaContent.trim() ? (
            <p role="alert" className="loi">
              Không đọc được mã khởi tạo. Hãy kiểm tra tệp docs/schema.sql.
            </p>
          ) : (
            <>
              <ol className="list-decimal pl-6 space-y-2">
                <li>Chép mã SQL bên dưới.</li>
                <li>
                  Mở{" "}
                  <a
                    href="https://supabase.com/dashboard/project/_/sql/new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block py-3 underline text-(--son)"
                  >
                    trình soạn thảo SQL
                  </a>{" "}
                  của dự án.
                </li>
                <li>Dán mã vừa chép vào khung soạn thảo.</li>
                <li>Chọn chạy mã ở góc dưới bên phải.</li>
                <li>Quay lại đây và chọn Đăng nhập.</li>
              </ol>
              <p className="mt-6 font-mono">docs/schema.sql</p>
              <KhoiMa content={schemaContent} />
            </>
          )}
        </section>
      </TrangViec>
    </div>
  );
}
