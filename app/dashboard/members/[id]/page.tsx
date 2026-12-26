import { giaPha } from "@/utils/gia-pha";
import MemberDetailContent from "@/context/MemberDetailContent";
import { getProfile, getSupabase } from "@/utils/supabase/queries";

import { notFound, redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function MemberDetailPage({ params }: PageProps) {
  const { id } = await params;

  const profile = await getProfile();

  const isAdmin = profile?.role === "admin";
  if (!profile?.is_active)
    redirect(
      "/dashboard/members?view=hall&id=" +
        encodeURIComponent(id) +
        "&memberModalId=" +
        encodeURIComponent(id),
    );
  const shown = await giaPha(true);
  const { canEdit } = shown;
  const person = shown.persons.find((p) => p.id === id);
  if (!person) notFound();
  const supabase = await getSupabase();
  // Fetch Private Data if Admin
  let privateData = null;
  if (isAdmin) {
    const { data } = await supabase
      .from("person_details_private")
      .select("*")
      .eq("person_id", id)
      .single();
    privateData = data;
  }

  return (
    <main className="w-full min-w-0">
      <MemberDetailContent
        key={person.id}
        person={person}
        persons={shown.persons}
        relationships={shown.relationships}
        privateData={privateData}
        isAdmin={isAdmin}
        canEdit={canEdit}
      />
    </main>
  );
}
