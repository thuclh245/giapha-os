import { duLieuLich } from "@/components/lich/du-lieu";
import ToLich from "@/components/lich/ToLich";

export const metadata = { title: "Tờ lịch từng ngày" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ ngay?: string; chieu?: string }>;
}) {
  const [data, params] = await Promise.all([duLieuLich(), searchParams]);
  return (
    <ToLich
      key={params.ngay}
      {...data}
      preview={params.ngay}
      tv={params.chieu !== undefined}
    />
  );
}
