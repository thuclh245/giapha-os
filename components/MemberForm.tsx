"use client";

import { tinhTrang } from "@/utils/deceased";
import { Gender, Person } from "@/types";
import { createClient } from "@/utils/supabase/client";
import ChanDung from "./chung/ChanDung";
import { Lunar, Solar } from "lunar-javascript";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

const dateParts = [
  { key: "day", label: "Ngày", max: 31 },
  { key: "month", label: "Tháng", max: 12 },
  { key: "year", label: "Năm", max: undefined },
] as const;

type DatePart = (typeof dateParts)[number]["key"];
function DateFields({
  title,
  values,
  change,
}: {
  title: string;
  values: Record<DatePart, number | "">;
  change: (key: DatePart, value: string) => void;
}) {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="nhan">{title}</legend>
      <div className="grid grid-cols-3 gap-2">
        {dateParts.map(({ key, label, max }) => (
          <div key={key} className="min-w-0">
            <label className="nhan font-normal" htmlFor={id + key}>
              {label}
            </label>
            <input
              className="o-nhap px-2"
              id={id + key}
              type="number"
              min={max ? 1 : undefined}
              max={max}
              value={values[key]}
              onChange={(e) => change(key, e.target.value)}
            />
          </div>
        ))}
      </div>
    </fieldset>
  );
}

interface MemberFormProps {
  initialData?: Person;
  isEditing?: boolean;
  isAdmin?: boolean;
  /** Called with the saved person's ID after a successful save. Overrides default router.push. */
  onSuccess?: (personId: string) => void;
  /** Called when user clicks Cancel. Overrides default router.back(). */
  onCancel?: () => void;
}

export default function MemberForm({
  initialData,
  isEditing = false,
  isAdmin = false,
  onSuccess,
  onCancel,
}: MemberFormProps) {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [fullName, setFullName] = useState(initialData?.full_name || "");
  const [otherNames, setOtherNames] = useState(initialData?.other_names || "");
  const [gender, setGender] = useState<Gender>(initialData?.gender || "male");
  const [birthYear, setBirthYear] = useState<number | "">(
    initialData?.birth_year || "",
  );
  const [birthMonth, setBirthMonth] = useState<number | "">(
    initialData?.birth_month || "",
  );
  const [birthDay, setBirthDay] = useState<number | "">(
    initialData?.birth_day || "",
  );

  const [deathYear, setDeathYear] = useState<number | "">(
    initialData?.death_year || "",
  );
  const [deathMonth, setDeathMonth] = useState<number | "">(
    initialData?.death_month || "",
  );
  const [deathDay, setDeathDay] = useState<number | "">(
    initialData?.death_day || "",
  );

  const [deathLunarYear, setDeathLunarYear] = useState<number | "">(
    initialData?.death_lunar_year || "",
  );
  const [deathLunarMonth, setDeathLunarMonth] = useState<number | "">(
    initialData?.death_lunar_month || "",
  );
  const [deathLunarDay, setDeathLunarDay] = useState<number | "">(
    initialData?.death_lunar_day || "",
  );

  const [isDeceased, setIsDeceased] = useState<boolean>(
    initialData ? tinhTrang(initialData) === "mat" : false,
  );
  const [isInLaw, setIsInLaw] = useState<boolean>(
    initialData?.is_in_law || false,
  );

  const [birthOrder, setBirthOrder] = useState<number | "">(
    initialData?.birth_order || "",
  );
  const [generation, setGeneration] = useState<number | "">(
    initialData?.generation || "",
  );

  const savedId = useRef(isEditing ? initialData?.id : undefined);
  const savedAvatar = useRef(initialData?.avatar_url ?? null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    initialData?.avatar_url || null,
  );

  const [note, setNote] = useState(initialData?.note || "");

  // Private fields
  const [phoneNumber, setPhoneNumber] = useState(
    initialData?.phone_number ?? "",
  );
  const [occupation, setOccupation] = useState(initialData?.occupation ?? "");
  const [currentResidence, setCurrentResidence] = useState(
    initialData?.current_residence ?? "",
  );

  const slugify = (str: string) => {
    return str
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .replace(/([^0-9a-z-\s])/g, "")
      .replace(/(\s+)/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const handleSolarDeathChange = (
    field: "day" | "month" | "year",
    val: string,
  ) => {
    const num = val ? Number(val) : "";
    let d = deathDay;
    let m = deathMonth;
    let y = deathYear;

    if (field === "day") {
      d = num;
      setDeathDay(num);
    } else if (field === "month") {
      m = num;
      setDeathMonth(num);
    } else if (field === "year") {
      y = num;
      setDeathYear(num);
    }

    if (d !== "" && m !== "" && y !== "" && y > 100) {
      try {
        const solar = Solar.fromYmd(y, m, d);
        const lunar = solar.getLunar();
        setDeathLunarDay(lunar.getDay());
        setDeathLunarMonth(Math.abs(lunar.getMonth()));
        setDeathLunarYear(lunar.getYear());
      } catch {
        // Ignore invalid dates
      }
    }
  };

  const handleLunarDeathChange = (
    field: "day" | "month" | "year",
    val: string,
  ) => {
    const num = val ? Number(val) : "";
    let d = deathLunarDay;
    let m = deathLunarMonth;
    let y = deathLunarYear;

    if (field === "day") {
      d = num;
      setDeathLunarDay(num);
    } else if (field === "month") {
      m = num;
      setDeathLunarMonth(num);
    } else if (field === "year") {
      y = num;
      setDeathLunarYear(num);
    }

    if (d !== "" && m !== "" && y !== "" && y > 100) {
      try {
        const lunar = Lunar.fromYmd(y, m, d);
        const solar = lunar.getSolar();
        setDeathDay(solar.getDay());
        setDeathMonth(solar.getMonth());
        setDeathYear(solar.getYear());
      } catch {
        // Ignore invalid dates
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    // Validation
    const isValidDate = (
      day: number | "",
      month: number | "",
      year: number | "",
    ) => {
      if (day !== "" && (day < 1 || day > 31)) return false;
      if (month !== "" && (month < 1 || month > 12)) return false;
      if (year !== "" && year < 1) return false;

      if (day !== "" && month !== "") {
        const currentYear = year !== "" ? year : 2000;
        const daysInMonth = new Date(currentYear, month, 0).getDate();
        if (day > daysInMonth) return false;
      }
      return true;
    };

    if (!isValidDate(birthDay, birthMonth, birthYear)) {
      setError("Ngày sinh không hợp lệ. Vui lòng kiểm tra lại.");
      setLoading(false);
      return;
    }

    let finalDeathDay = deathDay;
    let finalDeathMonth = deathMonth;
    let finalDeathYear = deathYear;
    let finalDeathLunarDay = deathLunarDay;
    let finalDeathLunarMonth = deathLunarMonth;
    let finalDeathLunarYear = deathLunarYear;

    if (
      isDeceased &&
      deathLunarDay !== "" &&
      deathLunarMonth !== "" &&
      deathLunarYear !== "" &&
      (deathDay === "" || deathMonth === "" || deathYear === "")
    ) {
      try {
        const lunarDate = Lunar.fromYmd(
          deathLunarYear,
          deathLunarMonth,
          deathLunarDay,
        );
        const solarDate = lunarDate.getSolar();
        finalDeathDay = solarDate.getDay();
        finalDeathMonth = solarDate.getMonth();
        finalDeathYear = solarDate.getYear();
      } catch {
        setError("Ngày âm lịch không hợp lệ. Vui lòng kiểm tra lại.");
        setLoading(false);
        return;
      }
    } else if (
      isDeceased &&
      deathDay !== "" &&
      deathMonth !== "" &&
      deathYear !== "" &&
      (deathLunarDay === "" || deathLunarMonth === "" || deathLunarYear === "")
    ) {
      // Sync from Solar back to Lunar
      try {
        const solarDate = Solar.fromYmd(deathYear, deathMonth, deathDay);
        const lunarDate = solarDate.getLunar();
        finalDeathLunarDay = lunarDate.getDay();
        finalDeathLunarMonth = Math.abs(lunarDate.getMonth());
        finalDeathLunarYear = lunarDate.getYear();
      } catch {
        // Safe fallback if conversion fails
      }
    } else if (!isDeceased) {
      // Clear all
      finalDeathDay = "";
      finalDeathMonth = "";
      finalDeathYear = "";
      finalDeathLunarDay = "";
      finalDeathLunarMonth = "";
      finalDeathLunarYear = "";
    }

    if (
      isDeceased &&
      !isValidDate(finalDeathDay, finalDeathMonth, finalDeathYear)
    ) {
      setError("Ngày mất không hợp lệ. Vui lòng kiểm tra lại.");
      setLoading(false);
      return;
    }

    if (
      isDeceased &&
      birthYear !== "" &&
      finalDeathYear !== "" &&
      finalDeathYear < birthYear
    ) {
      setError("Năm mất phải lớn hơn hoặc bằng năm sinh.");
      setLoading(false);
      return;
    }

    try {
      const previousAvatar = savedAvatar.current;

      // Update person data helper to avoid duplication
      const getPersonData = (url: string | null) => ({
        full_name: fullName,
        gender,
        birth_year: birthYear === "" ? null : Number(birthYear),
        birth_month: birthMonth === "" ? null : Number(birthMonth),
        birth_day: birthDay === "" ? null : Number(birthDay),
        death_year:
          isDeceased && finalDeathYear !== "" ? Number(finalDeathYear) : null,
        death_month:
          isDeceased && finalDeathMonth !== "" ? Number(finalDeathMonth) : null,
        death_day:
          isDeceased && finalDeathDay !== "" ? Number(finalDeathDay) : null,
        death_lunar_year:
          isDeceased && finalDeathLunarYear !== ""
            ? Number(finalDeathLunarYear)
            : null,
        death_lunar_month:
          isDeceased && finalDeathLunarMonth !== ""
            ? Number(finalDeathLunarMonth)
            : null,
        death_lunar_day:
          isDeceased && finalDeathLunarDay !== ""
            ? Number(finalDeathLunarDay)
            : null,
        is_deceased: isDeceased,
        is_in_law: isInLaw,
        birth_order: birthOrder === "" ? null : Number(birthOrder),
        generation: generation === "" ? null : Number(generation),
        other_names: otherNames || null,
        avatar_url: url,
        note: note || null,
      });

      let currentPersonId = savedId.current;

      // For a new member, we must insert first to get the ID for the avatar filename
      if (!currentPersonId) {
        const { data: newPerson, error: createError } = await supabase
          .from("persons")
          .insert(getPersonData(previousAvatar))
          .select()
          .single();
        if (createError) throw createError;
        currentPersonId = newPerson.id;
        savedId.current = currentPersonId;
      } else {
        // Update existing member info first
        const { error: updateError } = await supabase
          .from("persons")
          .update(getPersonData(previousAvatar))
          .eq("id", currentPersonId)
          .select("id")
          .single();
        if (updateError) throw updateError;
      }

      // Upsert private data (only if admin and currentPersonId exists)
      if (isAdmin && currentPersonId) {
        const normalizedData = {
          person_id: currentPersonId,
          phone_number: phoneNumber?.trim() || null,
          occupation: occupation?.trim() || null,
          current_residence: currentResidence?.trim() || null,
        };

        const hasData =
          normalizedData.phone_number ||
          normalizedData.occupation ||
          normalizedData.current_residence;

        if (hasData) {
          const { error } = await supabase
            .from("person_details_private")
            .upsert(normalizedData);

          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("person_details_private")
            .delete()
            .eq("person_id", currentPersonId);

          if (error) throw error;
        }
      }
      // Giữ đường dẫn cũ cho đến khi cả hồ sơ và thông tin riêng đã lưu.
      if (avatarFile || removeAvatar) {
        const storage = supabase.storage.from("avatars");
        let nextUrl: string | null = null;
        if (avatarFile) {
          const extension = avatarFile.name
            .split(".")
            .pop()
            ?.replace(/[^a-z0-9]/gi, "");
          const path = `${currentPersonId}_${slugify(fullName)}_${crypto.randomUUID()}.${extension || "jpg"}`;
          try {
            const { error } = await storage.upload(path, avatarFile);
            if (error) throw error;
            nextUrl = storage.getPublicUrl(path).data.publicUrl;
          } catch {
            setError("Đã lưu hồ sơ, ảnh chưa tải được. Bấm lưu để thử lại.");
            return;
          }
        }
        const { error } = await supabase
          .from("persons")
          .update({ avatar_url: nextUrl })
          .eq("id", currentPersonId)
          .select("id")
          .single();
        if (error) {
          setError("Đã lưu hồ sơ, chưa cập nhật được ảnh. Bấm lưu để thử lại.");
          return;
        }
        savedAvatar.current = nextUrl;
        setAvatarFile(null);
        setRemoveAvatar(false);
        if (previousAvatar && previousAvatar !== nextUrl) {
          try {
            const base = storage.getPublicUrl("").data.publicUrl;
            if (previousAvatar.startsWith(base)) {
              const path = decodeURIComponent(
                previousAvatar.slice(base.length).split(/[?#]/)[0],
              );
              // Một ảnh nhập từ bản cũ có thể được nhiều hồ sơ dùng chung.
              const { data: users, error: readError } = await supabase
                .from("persons")
                .select("id")
                .eq("avatar_url", previousAvatar)
                .limit(1);
              if (
                !readError &&
                users?.length === 0 &&
                path &&
                !path.includes("/") &&
                path !== "." &&
                path !== ".."
              ) {
                const { error } = await storage.remove([path]);
                if (error) console.warn("Chưa gỡ được tệp ảnh cũ.");
              }
            }
          } catch {
            console.warn("Chưa gỡ được tệp ảnh cũ.");
          }
        }
      }
      // After save: use callback if provided, otherwise fall back to page navigation
      if (!currentPersonId)
        throw new Error("Không lấy được ID thành viên sau khi lưu.");
      if (onSuccess) {
        onSuccess(currentPersonId);
      } else {
        router.push("/dashboard/members/" + currentPersonId);
        router.refresh();
      }
    } catch (err) {
      console.error("Error saving member:", err);
      setError("Chưa lưu được hồ sơ. Hãy thử lại.");
    } finally {
      setLoading(false);
    }
  };

  const prefix = useId();
  useEffect(
    () => () => {
      if (avatarPreview?.startsWith("blob:"))
        URL.revokeObjectURL(avatarPreview);
    },
    [avatarPreview],
  );
  const portrait = {
    id: initialData?.id ?? "",
    gender,
    generation: generation || null,
    is_deceased: isDeceased,
    avatar_url: avatarPreview,
  };
  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-6 wrap-anywhere [&_input]:scroll-my-32 [&_select]:scroll-my-32 [&_textarea]:scroll-my-32"
    >
      <section>
        <h3 className="tieu-muc">Thông tin chung</h3>
        <p className="mb-4">Để trống nếu không rõ.</p>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <ChanDung person={portrait} className="[--co:5rem]" />
          <label htmlFor={prefix + "-avatar"} className="chon-tep">
            <input
              id={prefix + "-avatar"}
              type="file"
              accept="image/*"
              disabled={loading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setRemoveAvatar(false);
                  setAvatarFile(file);
                  e.target.value = "";
                  setAvatarPreview(URL.createObjectURL(file));
                }
              }}
            />
            Chọn ảnh
          </label>
          {avatarPreview && (
            <button
              type="button"
              className="nut"
              disabled={loading}
              onClick={() => {
                setRemoveAvatar(true);
                setAvatarFile(null);
                setAvatarPreview(null);
              }}
            >
              Dùng hình tượng trưng
            </button>
          )}
          <span className="text-base">
            {avatarFile?.name || "PNG, JPG, GIF · tối đa 2 MB"}
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label className="nhan" htmlFor={prefix + "-fullName"}>
              Họ và tên *
            </label>
            <input
              id={prefix + "-fullName"}
              className="o-nhap"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="min-w-0">
            <label className="nhan" htmlFor={prefix + "-otherNames"}>
              Tên gọi khác
            </label>
            <input
              id={prefix + "-otherNames"}
              className="o-nhap"
              placeholder="Ví dụ như Tí"
              type="text"
              value={otherNames}
              onChange={(e) => setOtherNames(e.target.value)}
            />
          </div>
          <div className="min-w-0">
            <label className="nhan" htmlFor={prefix + "-gender"}>
              Giới tính *
            </label>
            <select
              id={prefix + "-gender"}
              className="o-nhap"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
            >
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="other">Khác</option>
            </select>
          </div>
          <label
            htmlFor={prefix + "-isInLaw"}
            className="flex min-h-12 items-center gap-3 self-end cursor-pointer"
          >
            <input
              id={prefix + "-isInLaw"}
              className="o-tich"
              type="checkbox"
              checked={isInLaw}
              onChange={(e) => setIsInLaw(e.target.checked)}
            />
            Con dâu hoặc con rể
          </label>
          <div className="min-w-0">
            <label className="nhan" htmlFor={prefix + "-birthOrder"}>
              Con thứ
            </label>
            <input
              id={prefix + "-birthOrder"}
              className="o-nhap"
              type="number"
              min="1"
              value={birthOrder}
              onChange={(e) =>
                setBirthOrder(e.target.value ? Number(e.target.value) : "")
              }
            />
          </div>
          <div className="min-w-0">
            <label className="nhan" htmlFor={prefix + "-generation"}>
              Đời thứ
            </label>
            <input
              id={prefix + "-generation"}
              className="o-nhap"
              type="number"
              min="1"
              value={generation}
              onChange={(e) =>
                setGeneration(e.target.value ? Number(e.target.value) : "")
              }
            />
          </div>
        </div>
      </section>
      <section>
        <h3 className="tieu-muc">Ngày tháng</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <DateFields
            title="Ngày sinh (dương lịch)"
            values={{ day: birthDay, month: birthMonth, year: birthYear }}
            change={(part, value) => {
              const update = {
                day: setBirthDay,
                month: setBirthMonth,
                year: setBirthYear,
              };
              update[part](value ? Number(value) : "");
            }}
          />
          <label
            htmlFor={prefix + "-isDeceased"}
            className="flex min-h-12 items-center gap-3 self-end cursor-pointer"
          >
            <input
              id={prefix + "-isDeceased"}
              className="o-tich"
              type="checkbox"
              checked={isDeceased}
              onChange={(e) => {
                setIsDeceased(e.target.checked);
                if (!e.target.checked) {
                  setDeathYear("");
                  setDeathMonth("");
                  setDeathDay("");
                  setDeathLunarYear("");
                  setDeathLunarMonth("");
                  setDeathLunarDay("");
                }
              }}
            />
            Đã mất
          </label>
          {isDeceased && (
            <>
              <DateFields
                title="Ngày mất (âm lịch)"
                values={{
                  day: deathLunarDay,
                  month: deathLunarMonth,
                  year: deathLunarYear,
                }}
                change={handleLunarDeathChange}
              />
              <DateFields
                title="Ngày mất (dương lịch)"
                values={{ day: deathDay, month: deathMonth, year: deathYear }}
                change={handleSolarDeathChange}
              />
            </>
          )}
        </div>
      </section>
      <div className="min-w-0">
        <label className="nhan" htmlFor={prefix + "-note"}>
          Ghi chú
        </label>
        <textarea
          id={prefix + "-note"}
          className="o-nhap"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      {isAdmin && (
        <section>
          <h3 className="tieu-muc">Thông tin riêng tư</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="nhan" htmlFor={prefix + "-phoneNumber"}>
                Số điện thoại
              </label>
              <input
                id={prefix + "-phoneNumber"}
                className="o-nhap disabled:opacity-60"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                disabled={isDeceased}
              />
            </div>
            <div className="min-w-0">
              <label className="nhan" htmlFor={prefix + "-occupation"}>
                Nghề nghiệp
              </label>
              <input
                id={prefix + "-occupation"}
                className="o-nhap"
                type="text"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
              />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <label className="nhan" htmlFor={prefix + "-currentResidence"}>
                Nơi ở hiện tại
              </label>
              <input
                id={prefix + "-currentResidence"}
                className="o-nhap"
                type="text"
                value={currentResidence}
                onChange={(e) => setCurrentResidence(e.target.value)}
              />
            </div>
          </div>
        </section>
      )}
      <div
        className={`sticky z-1 border-t border-(--lua-vien) bg-(--lua-the) py-3 ${onCancel ? "bottom-0" : "bottom-[calc(4.4rem+env(safe-area-inset-bottom))] min-[861px]:bottom-0"}`}
      >
        {error && (
          <p className="loi mb-2" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            className="nut"
            type="button"
            disabled={loading}
            onClick={() => (onCancel ? onCancel() : router.back())}
          >
            Hủy
          </button>
          <button className="nut chinh" type="submit" disabled={loading}>
            {loading ? "Đang lưu…" : "Lưu"}
          </button>
        </div>
      </div>
    </form>
  );
}
