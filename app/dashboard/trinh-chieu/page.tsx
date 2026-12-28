import { giaPha } from "@/utils/gia-pha";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { redirect } from "next/navigation";

import Home from "../page";

import { duLieuLich, withoutPrivateFields } from "@/components/lich/du-lieu";
import TrinhChieu from "@/components/lich/TrinhChieu";

export const metadata = { title: "Trình chiếu gia phả" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ chieu?: string }>;
}) {
  // Cây đọc chế độ trình chiếu từ useSearchParams trong trình duyệt.
  if ((await searchParams).chieu === undefined)
    redirect("/dashboard/trinh-chieu?chieu");
  const params = Promise.resolve({ chieu: "", view: "hall" });
  const [data, shown] = await Promise.all([duLieuLich(), giaPha()]);
  const persons = shown.persons.map(withoutPrivateFields);
  const relationships = normalizeFamilyRelationships(
    shown.relationships,
    new Map(persons.map((p) => [p.id, p])),
  );
  return (
    <TrinhChieu
      data={data}
      home={persons.length ? null : <Home searchParams={params} />}
      tree={persons.length ? { persons, relationships } : null}
    />
  );
}
