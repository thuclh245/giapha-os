"use client";

import { uploadGalleryImage } from "@/utils/supabase/storage";
import { createClient } from "@/utils/supabase/client";
import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import HopThoai, { useXacNhan } from "../chung/HopThoai";
import { CalendarDays } from "lucide-react";
import styles from "../anh-gia-dinh/album.module.css";

import { GalleryItem } from "@/types";

function displayDate(value: string) {
  return value.split("T")[0].split("-").reverse().join("/");
}
// Ngày chụp có thể bỏ trống. Dùng chính ô date để kiểm tra ngày như trước.
function photoDate(text: string) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4,})$/.exec(text);
  return match
    ? [match[3], match[2].padStart(2, "0"), match[1].padStart(2, "0")].join("-")
    : "";
}
interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialData?: GalleryItem | null;
}

export default function UploadModal({
  isOpen,
  onClose,
  onSuccess,
  initialData,
}: UploadModalProps) {
  const [ask, dialog] = useXacNhan();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState(initialData?.image_url || "");
  const [title, setTitle] = useState(initialData?.title || "");
  const [description, setDescription] = useState(
    initialData?.description || "",
  );
  const [dateText, setDateText] = useState(
    displayDate(initialData?.event_date || ""),
  );
  const eventDate = photoDate(dateText);
  const [isUploading, setIsUploading] = useState(false);
  // Bấm lại sau khi lỗi thì dùng tiếp mã và ảnh đã tải, không tạo thêm.
  const lan = useRef<{ id?: string; file?: File; url?: string }>({});
  const [error, setError] = useState<string | null>(null);

  const dateInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  function choose(selected?: File) {
    if (!selected) return;
    if (
      !/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/.test(selected.type) ||
      selected.size > 10 * 1024 * 1024
    ) {
      setError("Chọn tệp ảnh tối đa 10 MB.");
      return;
    }
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setError(null);
  }
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isUploading) return;
    if (dateText && !dateInputRef.current?.value) {
      setError("Ngày chụp không hợp lệ. Hãy nhập ngày/tháng/năm.");
      return;
    }
    if (!initialData && !file) {
      setError("Vui lòng chọn ảnh.");
      return;
    }
    if (!title.trim()) {
      setError("Hãy nhập tên ảnh.");
      return;
    }

    setIsUploading(true);
    setError(null);

    try {
      let finalUrl = initialData?.image_url || "";

      // 1. Upload to storage (only if new file selected)
      if (file && lan.current.file === file) finalUrl = lan.current.url!;
      else if (file) {
        const { url, error: uploadError } = await uploadGalleryImage(file);
        if (uploadError || !url) {
          throw new Error("Lỗi khi tải ảnh lên. Vui lòng thử lại.");
        }
        finalUrl = url;
        lan.current = { ...lan.current, file, url };
      }

      // 2. Save to database
      const supabase = createClient();

      const itemData = {
        title: title.trim(),
        description: description || null,
        image_url: finalUrl,
        event_date:
          initialData?.event_date &&
          displayDate(initialData.event_date) === dateText
            ? initialData.event_date
            : eventDate || null,
      };

      if (initialData) {
        // Update
        const { error: dbError } = await supabase
          .from("gallery_items")
          .update(itemData)
          .eq("id", initialData.id)
          .select("id")
          .single();
        if (dbError) throw dbError;
      } else {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error("Phiên đăng nhập đã hết hạn.");
        const { error: dbError } = await supabase.from("gallery_items").upsert([
          {
            id: (lan.current.id ??= crypto.randomUUID()),
            ...itemData,
            created_by: userData.user.id,
          },
        ]);
        if (dbError) throw dbError;
      }

      // Success
      resetForm();
      onSuccess();
    } catch {
      setError("Chưa lưu được ảnh. Hãy thử lại.");
    } finally {
      setIsUploading(false);
    }
  };

  const resetForm = () => {
    lan.current = {};
    setFile(null);
    setPreview("");
    setTitle("");
    setDescription("");
    setDateText("");
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = async () => {
    if (isUploading) return;
    const changed =
      file ||
      title !== (initialData?.title ?? "") ||
      description !== (initialData?.description ?? "") ||
      dateText !== displayDate(initialData?.event_date ?? "");
    if (changed && !(await ask({ ten: "Bỏ thay đổi chưa lưu?", nut: "Bỏ thay đổi" })))
      return;
    resetForm();
    onClose();
  };

  if (!isOpen) return null;
  return (
    <HopThoai
      ten={initialData ? "Sửa ảnh" : "Thêm ảnh"}
      dong={handleClose}
      ban={isUploading}
    >
      {dialog}
      <form
        className={styles.edit}
        onSubmit={handleSubmit}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!isUploading) choose(e.dataTransfer.files[0]);
        }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <label className="chon-tep" htmlFor="photo-file">
            Chọn ảnh
            <input
              id="photo-file"
              ref={fileInputRef}
              disabled={isUploading}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif"
              onChange={(e) => choose(e.target.files?.[0])}
            />
          </label>
          <span>{file?.name || "Hoặc thả ảnh vào đây · tối đa 10 MB"}</span>
        </div>
        {preview && (
          <div>
            <Image
              unoptimized
              width={800}
              height={500}
              src={preview}
              alt="Ảnh xem trước"
            />
            {file && (
              <button
                type="button"
                className="nut"
                disabled={isUploading}
                onClick={() => {
                  setFile(null);
                  setPreview(initialData?.image_url ?? "");
                  setError(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                Bỏ chọn ảnh
              </button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="loi">
            {error}
          </p>
        )}
        <label className="nhan" htmlFor="photo-title">
          Tên ảnh
          <input
            disabled={isUploading}
            id="photo-title"
            className="o-nhap mt-1 font-normal"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="relative">
          <label className="nhan" htmlFor="photo-date">
            Ngày chụp (nếu nhớ)
          </label>
          <input
            disabled={isUploading}
            id="photo-date"
            className="o-nhap pr-14"
            placeholder="Ngày/tháng/năm"
            value={dateText}
            onChange={(e) => setDateText(e.target.value)}
          />
          <div className="absolute bottom-0 right-0 grid size-12 place-items-center focus-within:outline-2">
            <CalendarDays aria-hidden />
            <input
              disabled={isUploading}
              ref={dateInputRef}
              type="date"
              aria-label="Chọn ngày chụp trên lịch"
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              value={eventDate}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.();
                } catch {
                  /* Dùng bộ chọn mặc định. */
                }
              }}
              onChange={(e) => setDateText(displayDate(e.target.value))}
            />
          </div>
        </div>
        <label className="nhan" htmlFor="photo-description">
          Chú thích
          <textarea
            disabled={isUploading}
            id="photo-description"
            className="o-nhap mt-1 font-normal"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <div className="hang-nut">
          <button
            type="button"
            className="nut"
            disabled={isUploading}
            onClick={handleClose}
          >
            Hủy
          </button>
          <button
            className="nut chinh"
            disabled={isUploading || (!initialData && !file) || !title.trim()}
          >
            {isUploading
              ? "Đang lưu…"
              : initialData
                ? "Lưu thay đổi"
                : "Thêm ảnh"}
          </button>
        </div>
      </form>
    </HopThoai>
  );
}
