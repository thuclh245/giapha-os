// Cho trình thu thập đọc chỉ thị noindex, kể cả trên các URL đã được lập chỉ mục.
export default function robots() {
  return { rules: { userAgent: "*", allow: "/" } };
}
