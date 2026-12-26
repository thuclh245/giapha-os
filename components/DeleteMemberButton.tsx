"use client";

import { deleteMemberProfile } from "@/app/actions/member";
import { useXacNhan } from "./chung/HopThoai";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { useState } from "react";

interface DeleteMemberButtonProps {
  memberId: string;
  memberName: string;
  className?: string;
}

export default function DeleteMemberButton({
  memberId,
  memberName,
  className = "",
}: DeleteMemberButtonProps) {
  const [hoi, hop] = useXacNhan();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (
      !(await hoi({
        ten: `Xóa hồ sơ của ${memberName}?`,
        noi: "Không thể hoàn tác.",
        nut: "Xóa",
      }))
    )
      return;
    setIsDeleting(true);
    setError(null);
    try {
      const result = await deleteMemberProfile(memberId);
      if (result?.error) {
        setError(
          result.error.includes("Admin")
            ? "Bạn không có quyền xóa hồ sơ."
            : result.error,
        );
        setIsDeleting(false);
        return;
      }
      // Note: the server action will redirect on success
    } catch (err) {
      if (isRedirectError(err)) {
        throw err;
      }
      console.error("Delete failed:", err);
      setError("Chưa xóa được hồ sơ. Hãy thử lại.");
      setIsDeleting(false);
    }
  };

  return (
    <div className={`relative wrap-anywhere ${className}`}>
      {hop}
      <button
        type="button"
        onClick={handleDelete}
        disabled={isDeleting}
        className="nut text-(--son)"
      >
        {isDeleting ? "Đang xoá..." : "Xoá hồ sơ"}
      </button>

      {error && (
        <p role="alert" className="loi mt-2">
          {error}
        </p>
      )}
    </div>
  );
}
