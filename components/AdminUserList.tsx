"use client";

import {
  adminCreateUser,
  changeUserRole,
  deleteUser,
  toggleUserStatus,
} from "@/app/actions/user";
import config from "@/app/config";
import DonDangKy from "./DonDangKy";
import s from "./tai-khoan.module.css";
import { Person, Relationship, AdminUserData, UserRole } from "@/types";
import TrangViec from "./chung/TrangViec";
import HopThoai, { useXacNhan } from "./chung/HopThoai";
import { Trash } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const roleLabels: Record<UserRole, string> = {
  admin: "Quản trị viên",
  editor: "Biên tập viên",
  member: "Thành viên",
};

interface AdminUserListProps {
  people: Person[];
  links: Relationship[];
  initialUsers: AdminUserData[];
  currentUserId: string;
}

interface Notification {
  message: string;
  type: "success" | "error" | "info";
}

export default function AdminUserList({
  people,
  links,
  initialUsers: users,
  currentUserId,
}: AdminUserListProps) {
  const [hoi, hop] = useXacNhan();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const createForm = useRef<HTMLFormElement>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [notification, setNotification] = useState<Notification | null>(null);
  const isDemo = () => window.location.hostname === config.demoDomain;

  const showNotification = (
    message: string,
    type: "success" | "error" | "info" = "info",
  ) => {
    setNotification({ message, type });
  };
  useEffect(() => {
    if (!notification) return;
    const timer = setTimeout(() => setNotification(null), 5000);
    return () => clearTimeout(timer);
  }, [notification]);

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    if (isDemo()) {
      showNotification("Không thể sửa tài khoản dùng thử.", "info");
      return;
    }
    try {
      setLoadingId(userId);
      const result = await changeUserRole(userId, newRole);

      if (!result || "error" in result) {
        showNotification("Chưa thể đổi vai trò.", "error");
        return;
      }

      showNotification("Đã đổi vai trò.", "success");
    } catch {
      showNotification("Chưa thể đổi vai trò.", "error");
    } finally {
      setLoadingId(null);
    }
  };

  const handleStatusChange = async (userId: string, newStatus: boolean) => {
    if (isDemo()) {
      showNotification("Không thể sửa tài khoản dùng thử.", "info");
      return;
    }
    try {
      setLoadingId(userId);
      const result = await toggleUserStatus(userId, newStatus);

      if (!result || "error" in result) {
        showNotification("Chưa thể đổi trạng thái.", "error");
        return;
      }

      showNotification(
        `Đã ${newStatus ? "mở khóa" : "khóa"} tài khoản.`,
        "success",
      );
    } catch {
      showNotification("Chưa thể đổi trạng thái.", "error");
    } finally {
      setLoadingId(null);
    }
  };

  const handleDelete = async (userId: string) => {
    if (isDemo()) {
      showNotification("Không thể sửa tài khoản dùng thử.", "info");
      return;
    }
    if (
      !(await hoi({
        ten: "Xóa vĩnh viễn tài khoản này?",
        noi: users.find((u) => u.id === userId)?.email,
        nut: "Xóa",
      }))
    )
      return;
    try {
      setLoadingId(userId);
      const result = await deleteUser(userId);

      if (!result || "error" in result) {
        showNotification("Chưa thể xóa tài khoản.", "error");
        return;
      }

      showNotification("Đã xóa tài khoản.", "success");
    } catch {
      showNotification("Chưa thể xóa tài khoản.", "error");
    } finally {
      setLoadingId(null);
    }
  };

  const closeCreate = async () => {
    if (isCreating) return;
    if (createForm.current) {
      const fields = new FormData(createForm.current);
      const changed =
        fields.get("email") ||
        fields.get("password") ||
        fields.get("role") !== "member" ||
        fields.get("is_active") !== "true";
      if (changed && !(await hoi({ ten: "Bỏ thông tin vừa nhập?", nut: "Bỏ" })))
        return;
    }
    setNotification(null);
    setIsCreateModalOpen(false);
  };

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isCreating) return;
    if (isDemo()) {
      showNotification("Trang dùng thử không cho tạo tài khoản.", "info");
      setIsCreateModalOpen(false);
      return;
    }
    setIsCreating(true);
    const formData = new FormData(e.currentTarget);
    try {
      const result = await adminCreateUser(formData);

      if (!result || "error" in result) {
        showNotification(
          result?.error === "Vai trò không hợp lệ."
            ? result.error
            : result?.error.includes("bắt buộc")
              ? "Hãy nhập địa chỉ thư và mật khẩu."
              : "Chưa thể tạo tài khoản. Hãy kiểm tra lại địa chỉ thư.",
          "error",
        );
        return;
      }

      showNotification("Đã tạo tài khoản.", "success");
      setIsCreateModalOpen(false);
    } catch {
      showNotification("Chưa thể tạo tài khoản.", "error");
    } finally {
      setIsCreating(false);
    }
  };

  const approved = users.filter((u) => !u.vai);
  const pending = users.filter((u) => u.vai);
  const bao = notification && (
    <p
      role="status"
      className={notification.type === "error" ? "loi my-3" : "my-3"}
    >
      {notification.message}
    </p>
  );
  return (
    <TrangViec
      ten="Tài khoản"
      nut={
        <button
          className="nut chinh"
          disabled={loadingId !== null}
          onClick={() => {
            setNotification(null);
            setIsCreateModalOpen(true);
          }}
        >
          Tạo tài khoản
        </button>
      }
    >
      {hop}
      {!isCreateModalOpen && bao}
      <div className={s["nguoi-cho"]}>
        {!!pending.length && (
          <h2 className="tieu-muc">Chờ duyệt ({pending.length})</h2>
        )}
        {pending.map((d) => (
          <DonDangKy
            key={d.id}
            d={d}
            people={people}
            links={links}
            users={users}
            reject={() => handleDelete(d.id)}
            disabled={loadingId !== null}
          />
        ))}
        <h2 className="tieu-muc">Tài khoản đã duyệt</h2>
      </div>
      <table className="bang-lua max-lg:block lg:rounded-3xl lg:overflow-hidden lg:border-separate lg:border-spacing-0 lg:bg-(--lua-the)">
        <thead className="max-lg:sr-only">
          <tr>
            <th>Thư điện tử</th>
            <th>Vai trò</th>
            <th>Trạng thái</th>
            <th>Ngày tạo</th>
            <th className="text-right">Thao tác</th>
          </tr>
        </thead>
        <tbody className="max-lg:grid max-lg:grid-cols-1 max-lg:gap-4">
          {approved.map((user) => {
            const self = user.id === currentUserId;
            const busy = loadingId !== null;
            return (
              <tr
                key={user.id}
                className="the-lua lg:border-0 lg:bg-transparent lg:p-0 max-lg:block max-lg:min-w-0 max-lg:[&>td]:flex max-lg:[&>td]:flex-wrap max-lg:[&>td]:items-center max-lg:[&>td]:justify-between max-lg:[&>td]:gap-2 max-lg:[&>td]:px-0 max-lg:[&>td]:py-2"
              >
                <td className="font-semibold wrap-anywhere max-lg:border-t-0 max-lg:flex-col max-lg:items-start! max-lg:gap-0! lg:max-w-xs">
                  {user.email}
                  <div className="font-(family-name:--serif) font-bold max-w-full">
                    {people.find((p) => p.id === user.person_id)?.full_name}
                  </div>
                </td>
                <td>
                  {self ? (
                    <>
                      <span className="lg:hidden">Vai trò</span>
                      {roleLabels[user.role]}
                    </>
                  ) : (
                    <>
                      <label className="lg:sr-only" htmlFor={`role-${user.id}`}>
                        Vai trò{" "}
                        <span className="sr-only">của {user.email}</span>
                      </label>
                      <select
                        id={`role-${user.id}`}
                        value={user.role}
                        onChange={(e) =>
                          handleRoleChange(user.id, e.target.value as UserRole)
                        }
                        disabled={busy}
                        className="o-nhap w-auto max-w-full"
                      >
                        <option value="admin">{roleLabels.admin}</option>
                        <option value="editor">{roleLabels.editor}</option>
                        <option value="member">{roleLabels.member}</option>
                      </select>
                    </>
                  )}
                </td>
                <td>
                  <span aria-hidden className="lg:hidden">
                    Trạng thái
                  </span>
                  <button
                    disabled={busy || self}
                    onClick={() => handleStatusChange(user.id, !user.is_active)}
                    className={`min-h-12 rounded-full border border-(--lua-vien) px-4 font-medium whitespace-nowrap ${user.is_active ? "bg-(--lua-nen)" : "bg-(--son) text-(--lua-the)"}`}
                    title={
                      self
                        ? "Không thể thay đổi trạng thái của chính bạn"
                        : user.is_active
                          ? "Nhấn để khóa"
                          : "Nhấn để mở khóa"
                    }
                  >
                    {user.is_active ? "Hoạt động" : "Đã khóa"}
                    {!self && (
                      <span className="sr-only">
                        {user.is_active ? " · Khóa " : " · Mở khóa "}
                        {user.email}
                      </span>
                    )}
                  </button>
                </td>
                <td>
                  <span aria-hidden className="lg:hidden">
                    Ngày tạo
                  </span>
                  {new Date(user.created_at).toLocaleDateString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  })}
                </td>
                <td className="text-right">
                  <span aria-hidden className="lg:hidden">
                    Thao tác
                  </span>
                  {self ? (
                    "Bạn"
                  ) : (
                    <button
                      title="Xóa tài khoản"
                      aria-label={`Xóa tài khoản ${user.email}`}
                      disabled={busy}
                      onClick={() => handleDelete(user.id)}
                      className="inline-grid size-12 place-items-center rounded-full text-(--son) hover:bg-(--lua-nen)"
                    >
                      <Trash aria-hidden className="size-5" />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
          {!approved.length && (
            <tr>
              <td colSpan={5}>Không tìm thấy tài khoản nào.</td>
            </tr>
          )}
        </tbody>
      </table>
      {isCreateModalOpen && (
        <HopThoai
          ten="Tạo tài khoản"
          dong={closeCreate}
          ban={isCreating}
        >
          <form
            method="post"
            ref={createForm}
            onSubmit={handleCreateUser}
            className="wrap-anywhere"
          >
            <fieldset disabled={isCreating} className="space-y-4">
              <div>
                <label htmlFor="account-email" className="nhan">
                  Địa chỉ thư điện tử <span className="text-(--son)">*</span>
                </label>
                <input
                  type="email"
                  id="account-email"
                  name="email"
                  required
                  className="o-nhap"
                  autoComplete="email"
                />
              </div>

              <div>
                <label htmlFor="account-password" className="nhan">
                  Mật khẩu <span className="text-(--son)">*</span>
                </label>
                <input
                  type="password"
                  id="account-password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  className="o-nhap"
                  placeholder="Ít nhất 6 ký tự"
                />
              </div>

              <div>
                <label htmlFor="account-role" className="nhan">
                  Vai trò
                </label>
                <select
                  id="account-role"
                  name="role"
                  className="o-nhap"
                  defaultValue="member"
                >
                  <option value="member">{roleLabels.member}</option>
                  <option value="editor">{roleLabels.editor}</option>
                  <option value="admin">{roleLabels.admin}</option>
                </select>
              </div>

              <div>
                <label htmlFor="account-is_active" className="nhan">
                  Trạng thái
                </label>
                <select
                  id="account-is_active"
                  name="is_active"
                  className="o-nhap"
                  defaultValue="true"
                >
                  <option value="true">Hoạt động</option>
                  <option value="false">Đã khóa</option>
                </select>
              </div>
            </fieldset>

            <div className="hang-nut">
              <button
                type="button"
                disabled={isCreating}
                onClick={closeCreate}
                className="nut"
              >
                Hủy
              </button>
              <button type="submit" disabled={isCreating} className="nut chinh">
                {isCreating ? "Đang tạo…" : "Tạo tài khoản"}
              </button>
            </div>
            {bao}
          </form>
        </HopThoai>
      )}
    </TrangViec>
  );
}
