"use client";

import HopThoai, { useXacNhan } from "./chung/HopThoai";
import { createClient } from "@/utils/supabase/client";
import { GalleryItem } from "@/types";
import { useState } from "react";
import Image from "next/image";
import styles from "./anh-gia-dinh/album.module.css";
const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
});
function date(value: string | null) {
  return value && Number.isFinite(Date.parse(value))
    ? dateFormat.format(new Date(value))
    : "Ảnh chưa ghi ngày";
}
function Photo({ item }: { item: GalleryItem }) {
  const [failed, setFailed] = useState(false);
  return failed || !item.image_url ? (
    <span className="block p-8 text-center">Không mở được ảnh</span>
  ) : (
    <Image
      unoptimized
      width={1200}
      height={800}
      src={item.image_url}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}

interface GalleryGridProps {
  items: GalleryItem[];
  isAdmin?: boolean;
  onEdit?: (item: GalleryItem) => void;
  onDeleteSuccess?: (id: string) => void;
}

export default function GalleryGrid({
  items,
  isAdmin,
  onEdit,
  onDeleteSuccess,
}: GalleryGridProps) {
  const [hoi, hop] = useXacNhan();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async (item: GalleryItem) => {
    if (
      !(await hoi({
        ten: item.title ? `Xóa ảnh “${item.title}”?` : "Xóa ảnh này?",
        noi: "Không thể hoàn tác.",
        nut: "Xóa",
      }))
    )
      return;
    setIsDeleting(true);
    try {
      const supabase = createClient();

      // Gỡ bản ghi trước. Làm ngược lại mà hỏng giữa chừng thì mất hẳn tệp ảnh.
      const { error } = await supabase
        .from("gallery_items")
        .delete()
        .eq("id", item.id)
        .select("id")
        .single();
      if (error) throw error;

      let fileFailed = false;
      const fileName = item.image_url?.split("/").pop();
      if (fileName) {
        const { error } = await supabase.storage
          .from("gallery")
          .remove([fileName]);
        fileFailed = !!error;
      }

      if (fileFailed)
        await hoi({
          ten: "Đã gỡ ảnh khỏi album nhưng chưa xóa được tệp ảnh.",
          chiBao: true,
        });
      setSelectedId(null);
      if (onDeleteSuccess) onDeleteSuccess(item.id);
    } catch (err) {
      console.error("Error deleting gallery item", err);
      await hoi({ ten: "Chưa xóa được ảnh. Hãy thử lại.", chiBao: true });
    } finally {
      setIsDeleting(false);
    }
  };

  if (!items.length) return <p>Nhà mình chưa có ảnh nào.</p>;
  const ordered = [...items].sort((a, b) =>
    a.event_date && b.event_date
      ? b.event_date.localeCompare(a.event_date) ||
        b.created_at.localeCompare(a.created_at)
      : Number(!!b.event_date) - Number(!!a.event_date) ||
        b.created_at.localeCompare(a.created_at),
  );
  const groups = new Map<string, GalleryItem[]>();
  for (const item of ordered) {
    const decade = Math.floor(Number(item.event_date?.slice(0, 4)) / 10) * 10;
    const key = decade ? "Những năm " + decade : "Ảnh chưa ghi ngày";
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  const index = ordered.findIndex((item) => item.id === selectedId);
  const current = ordered[index];
  function move(step: number) {
    if (!isDeleting)
      setSelectedId(
        ordered[(index + step + ordered.length) % ordered.length].id,
      );
  }
  return (
    <>
      <div className={styles.book}>
        {Array.from(groups, ([era, photos]) => (
          <section key={era}>
            <h2 className={era === "Ảnh chưa ghi ngày" ? "" : "so"}>{era}</h2>
            {photos.map((item) => (
              <button key={item.id} onClick={() => setSelectedId(item.id)}>
                <Photo key={item.image_url} item={item} />
                <strong>{item.title || "Ảnh gia đình"}</strong>
                {item.event_date && <span>{date(item.event_date)}</span>}
              </button>
            ))}
          </section>
        ))}
      </div>
      <div className="wrap-anywhere">{hop}</div>
      {current && (
        <div
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") move(-1);
            if (e.key === "ArrowRight") move(1);
          }}
        >
          <HopThoai
            ten="Xem ảnh"
            dong={() => setSelectedId(null)}
            ban={isDeleting}
            rong="64rem"
          >
            <div className={styles.viewer}>
              <div className={styles.bar}>
                {items.length > 1 && (
                  <button
                    className="nut"
                    disabled={isDeleting}
                    onClick={() => move(-1)}
                  >
                    ← Trước
                  </button>
                )}
                <span>
                  {index + 1} / {items.length}
                </span>
                {items.length > 1 && (
                  <button
                    className="nut"
                    disabled={isDeleting}
                    onClick={() => move(1)}
                  >
                    Sau →
                  </button>
                )}
              </div>
              <Photo key={current.id} item={current} />
              <div className={styles.caption} aria-live="polite">
                <strong>
                  {current.title} · {date(current.event_date)}
                </strong>
                {current.description && <p>{current.description}</p>}
              </div>
              <div className={styles.bar}>
                Đã thêm vào {date(current.created_at)}
                {isAdmin && (
                  <>
                    <button
                      className="nut"
                      disabled={isDeleting}
                      onClick={() => {
                        setSelectedId(null);
                        onEdit?.(current);
                      }}
                    >
                      Sửa
                    </button>
                    <button
                      className="nut text-(--son)"
                      disabled={isDeleting}
                      onClick={() => handleDelete(current)}
                    >
                      {isDeleting ? "Đang xóa…" : "Xóa"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </HopThoai>
        </div>
      )}
    </>
  );
}
