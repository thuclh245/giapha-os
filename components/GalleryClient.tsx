"use client";

import { GalleryItem } from "@/types";
import { useState } from "react";
import GalleryGrid from "./GalleryGrid";
import UploadModal from "./modal/UploadModal";
import styles from "./anh-gia-dinh/album.module.css";
import { useRouter } from "next/navigation";

export default function GalleryClient({
  initialItems,
  isAdmin,
}: {
  initialItems: GalleryItem[];
  isAdmin: boolean;
}) {
  const [removed, setRemoved] = useState<string[]>([]);
  const items = initialItems.filter((item) => !removed.includes(item.id));
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null);
  const router = useRouter();

  const handleUploadSuccess = () => {
    setIsModalOpen(false);
    setEditingItem(null);
    // Refresh the server component to get new data
    router.refresh();
  };

  const handleDeleteSuccess = (deletedId: string) => {
    setRemoved((prev) => [...prev, deletedId]);
    router.refresh();
  };

  const handleEdit = (item: GalleryItem) => {
    setEditingItem(item);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingItem(null);
  };

  return (
    <div className={items.length ? styles.album : styles.empty}>
      <div className={styles.bar}>
        <h1>Ảnh gia đình</h1>
        <button onClick={() => setIsModalOpen(true)} className="nut chinh">
          {items.length ? "Thêm ảnh" : "Thêm ảnh đầu tiên"}
        </button>
      </div>
      <GalleryGrid
        items={items}
        isAdmin={isAdmin}
        onEdit={handleEdit}
        onDeleteSuccess={handleDeleteSuccess}
      />

      {isModalOpen && (
        <UploadModal
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          onSuccess={handleUploadSuccess}
          initialData={editingItem}
        />
      )}
    </div>
  );
}
