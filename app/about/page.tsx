import Cong from "@/components/trang-chu/Cong";
import Link from "next/link";
export default function AboutPage() {
  return (
    <Cong about>
      <article>
        <h1>Giới thiệu</h1>
        <p>
          Con cháu có thể lần theo từng nhánh trên cây gia phả để tìm ông bà,
          tra cách xưng hô và xem ngày giỗ.
        </p>
        <p>
          Khi gặp bà con trong dịp giỗ, hãy chọn tên mình và tên người đối diện
          ở mục Xưng hô để biết nên gọi thế nào.
        </p>
        <p>
          Nếu chưa có tài khoản hoặc muốn bổ sung thông tin, xin liên hệ người
          quản lý gia phả.
        </p>
        <details className="mt-5">
          <summary className="cursor-pointer">
            Quyền riêng tư và liên hệ
          </summary>
          <p>
            Gia Phả OS là phần mềm mã nguồn mở. Tác giả chỉ cung cấp mã nguồn,
            không thu thập dữ liệu cá nhân và không có quyền truy cập dữ liệu
            của gia đình. Ứng dụng không theo dõi người dùng.
          </p>
          <p>
            Người triển khai lưu dữ liệu trong tài khoản Supabase của mình và có
            thể xuất, chuyển hoặc xóa dữ liệu.
          </p>
          <p>Góp ý hoặc báo thông tin sai, xin nói với người quản lý gia phả.</p>
          <Link className="underline" href="/dashboard">
            Về trang trong họ
          </Link>
        </details>
      </article>
    </Cong>
  );
}
