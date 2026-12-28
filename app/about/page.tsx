import { redirect } from "next/navigation";

// Đã bỏ trang Giới thiệu; đường dẫn cũ đưa về cổng vào.
export default function AboutPage() {
  redirect("/");
}
