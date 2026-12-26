import { giaPha } from "@/utils/gia-pha";

import config from "@/app/config";
import { MemberListProvider } from "@/context/MemberListContext";
import MembersViews from "@/components/MembersViews";
import MemberDetailModal from "@/components/modal/MemberDetailModal";

import { ViewMode } from "@/components/ViewToggle";

interface PageProps {
  searchParams: Promise<{ view?: string; rootId?: string; avatar?: string }>;
}
export default async function FamilyTreePage({ searchParams }: PageProps) {
  const { view, rootId, avatar } = await searchParams;
  const initialView = view as ViewMode | undefined;
  const initialShowAvatar = avatar !== "hide";

  const { persons, relationships, canEdit } = await giaPha(true);
  return (
    <MemberListProvider
      initialView={initialView}
      // Không tự chọn một gốc khi chưa có rootId để có thể hiển thị
      // tất cả các nhánh/chi độc lập trong cùng một gia phả.
      initialRootId={rootId ?? null}
      initialShowAvatar={initialShowAvatar}
    >
      <MembersViews
        siteName={config.siteName}
        persons={persons}
        relationships={relationships}
        canEdit={canEdit}
      />

      <MemberDetailModal persons={persons} relationships={relationships} />
    </MemberListProvider>
  );
}
