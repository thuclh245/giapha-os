import { redirect } from "next/navigation";
import Link from "next/link";
import TrangViec from "@/components/chung/TrangViec";
import HoSoToi from "@/components/HoSoToi";
import { normalizeFamilyRelationships } from "@/utils/treeHelpers";
import { giaPha } from "@/utils/gia-pha";
import { getSupabase } from "@/utils/supabase/queries";
import { giaDinh } from "@/utils/khop-dang-ky";
import type { Person } from "@/types";

export const metadata = { title: "Hồ sơ của tôi" };
export default async function Page() {
  const { data, error } = await (await getSupabase()).rpc("ho_so_cua_toi");
  if (error) throw error;
  if (!data) redirect("/dashboard");
  const { persons, relationships: raw } = await giaPha();
  const relationships = normalizeFamilyRelationships(
    raw,
    new Map(persons.map((p) => [p.id, p])),
  );
  const { parents, partners } = giaDinh(data.id, persons, relationships);
  const names = (group: Person[]) => group.map((p) => p.full_name).join(", ");
  return (
    <TrangViec
      ten="Hồ sơ của tôi"
      nut={
        <Link
          className="nut"
          href={"/dashboard/members?view=hall&id=" + data.id}
        >
          Xem tôi trên cây
        </Link>
      }
    >
      <HoSoToi
        key={data.id}
        // Ghi chú lấy bản đã lọc cho người xem.
        person={{ ...data, note: persons.find((p) => p.id === data.id)?.note ?? null }}
        parents={names(parents)}
        partners={names(partners)}
      />
    </TrangViec>
  );
}
