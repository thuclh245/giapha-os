"use client";

import { tinhTrang } from "@/utils/deceased";
import { Gender, Person, Relationship } from "@/types";
import { conThuTiep, gioiTheoTen } from "@/utils/thu-bac";
import PersonSelector from "./PersonSelector";
import { createClient } from "@/utils/supabase/client";
import { useXacNhan } from "./chung/HopThoai";
import ChanDung from "./chung/ChanDung";
import { lunar } from "./pha-he/dates";
import { solarFor } from "./lich/ngay";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

const dateParts = [
  { key: "day", label: "Ngày", max: 31 },
  { key: "month", label: "Tháng", max: 12 },
  { key: "year", label: "Năm", max: 9999 },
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
              className="o-nhap px-2 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
              id={id + key}
              type="number"
              min={1}
              inputMode="numeric"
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
  /** Khi thêm người mới: chọn người thân để tự nối và tự tính đời. */
  giaPha?: { persons: Person[]; relationships: Relationship[] };
  /** Called with the saved person's ID after a successful save. Overrides default router.push. */
  onSuccess?: (personId: string) => void;
  /** Called when user clicks Cancel. Overrides default router.back(). */
  onCancel?: () => void;
  onDirty?: () => void;
  onBusy?: (busy: boolean) => void;
}

export default function MemberForm({
  initialData,
  isEditing = false,
  isAdmin = false,
  giaPha,
  onSuccess,
  onCancel,
  onDirty,
  onBusy,
}: MemberFormProps) {
  const router = useRouter();
  const [ask, dialog] = useXacNhan();
  const changed = useRef(false);
  const saving = useRef(false);
  function markChanged() {
    changed.current = true;
    onDirty?.();
  }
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

  // Nối người mới vào gia đình
  const [vai, setVai] = useState<"con" | "vo-chong" | "sau">(
    giaPha && !isEditing ? "con" : "sau",
  );
  const [thanId, setThanId] = useState<string | null>(null);
  const [chaMeKia, setChaMeKia] = useState("");
  const [daNoi, setDaNoi] = useState(false);
  const than =
    vai === "sau" ? undefined : giaPha?.persons.find((p) => p.id === thanId);
  const nguoiCua = (id: string, spouse: boolean) => {
    const ids = new Set(
      giaPha?.relationships.flatMap((r) =>
        spouse
          ? r.type !== "marriage"
            ? []
            : r.person_a === id
              ? [r.person_b]
              : r.person_b === id
                ? [r.person_a]
                : []
          : r.type !== "marriage" && r.person_a === id
            ? [r.person_b]
            : [],
      ),
    );
    return giaPha?.persons.filter((p) => ids.has(p.id)) ?? [];
  };
  const banDoi = than && vai === "con" ? nguoiCua(than.id, true) : [];
  const nextOrder = (parent: Person, other?: Person) =>
    conThuTiep(nguoiCua(other?.gender === "male" ? other.id : parent.id, false));
  const chonThan = (id: string | null, role = vai) => {
    markChanged();
    setError(null);
    setThanId(id);
    const p = giaPha?.persons.find((q) => q.id === id);
    const spouses = p && role === "con" ? nguoiCua(p.id, true) : [];
    setChaMeKia(spouses.length === 1 ? spouses[0].id : "");
    setBirthOrder(
      p && role === "con" ? nextOrder(p, spouses.length === 1 ? spouses[0] : undefined) : "",
    );
    if (p && role === "vo-chong" && p.gender !== "other")
      setGender(p.gender === "male" ? "female" : "male");
  };
  const doiMoi = than
    ? than.generation == null
      ? null
      : than.generation + (vai === "con" ? 1 : 0)
    : generation === ""
      ? null
      : Number(generation);
  const dauReMoi = than ? vai === "vo-chong" && !than.is_in_law : isInLaw;

  const savedId = useRef(isEditing ? initialData?.id : undefined);
  const lastSaved = useRef<Partial<Person>>(initialData ?? {});
  // Lần lưu trước lỗi thì không chắc máy chủ đang giữ gì, lần sau gửi đủ các ô.
  // Mã đặt sẵn: mất phản hồi rồi bấm lại vẫn là một người.
  const newId = useRef("");
  // Ô đã gửi mà chưa rõ kết quả thì lần sau phải gửi lại.
  const unsure = useRef(new Set<string>());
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

  const savedPrivate = useRef({
    phone_number: initialData?.phone_number?.trim() || null,
    occupation: initialData?.occupation?.trim() || null,
    current_residence: initialData?.current_residence?.trim() || null,
  });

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

  // Hai ngày đầy đủ khớp nhau thì khi xóa bớt một bên, bỏ cả kết quả đổi cũ.
  const sameDate = () => {
    const am = lunar(deathYear || null, deathMonth || null, deathDay || null);
    return am && am.number === deathLunarYear && am.month === deathLunarMonth &&
      am.day === deathLunarDay;
  };
  const editedDate = useRef(false);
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

    editedDate.current = true;
    const am = d && m && y && y >= 1000 && y <= 9999 && lunar(y, m, d);
    if (am) {
      setDeathLunarDay(am.day);
      setDeathLunarMonth(am.month);
      setDeathLunarYear(am.number);
    } else if (sameDate()) {
      setDeathLunarDay("");
      setDeathLunarMonth("");
      setDeathLunarYear("");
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

    editedDate.current = true;
    const solar = d && m && y && solarFor(d, m, y, false);
    if (solar) {
      const [year, month, day] = solar.split("-").map(Number);
      setDeathDay(day);
      setDeathMonth(month);
      setDeathYear(year);
    } else if (sameDate()) {
      setDeathDay("");
      setDeathMonth("");
      setDeathYear("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || saving.current || dialog) return;
    if (!fullName.trim()) {
      setError("Hãy nhập họ và tên.");
      return;
    }
    if (vai !== "sau" && !than) {
      setError("Hãy chọn người thân, hoặc chọn Nối sau.");
      return;
    }
    if (banDoi.length && !chaMeKia) {
      setError("Hãy chọn cha hoặc mẹ còn lại.");
      return;
    }
    if (
      isDeceased && editedDate.current && deathLunarDay &&
      (deathLunarDay > 30 ||
        (deathLunarMonth && deathLunarYear && !sameDate() &&
          !solarFor(deathLunarDay, deathLunarMonth, deathLunarYear, false)))
    ) {
      setError("Ngày mất âm lịch không hợp lệ.");
      return;
    }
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

    if (
      isDeceased &&
      !isValidDate(deathDay, deathMonth, deathYear)
    ) {
      setError("Ngày mất không hợp lệ. Vui lòng kiểm tra lại.");
      setLoading(false);
      return;
    }

    if (
      isDeceased &&
      birthYear !== "" &&
      deathYear !== "" &&
      (deathYear < birthYear ||
        (deathYear === birthYear &&
          birthMonth &&
          deathMonth &&
          (deathMonth < birthMonth ||
            (deathMonth === birthMonth &&
              birthDay &&
              deathDay &&
              deathDay < birthDay))))
    ) {
      setError("Ngày mất không thể trước ngày sinh.");
      setLoading(false);
      return;
    }

    saving.current = true;
    onBusy?.(true);
    let failure = "Chưa lưu được hồ sơ. Hãy thử lại.";
    try {
      const previousAvatar = savedAvatar.current;

      const personData = {
        full_name: fullName.trim(),
        gender,
        birth_year: birthYear === "" ? null : Number(birthYear),
        birth_month: birthMonth === "" ? null : Number(birthMonth),
        birth_day: birthDay === "" ? null : Number(birthDay),
        death_year:
          isDeceased && deathYear !== "" ? Number(deathYear) : null,
        death_month:
          isDeceased && deathMonth !== "" ? Number(deathMonth) : null,
        death_day:
          isDeceased && deathDay !== "" ? Number(deathDay) : null,
        death_lunar_year:
          isDeceased && deathLunarYear !== ""
            ? Number(deathLunarYear)
            : null,
        death_lunar_month:
          isDeceased && deathLunarMonth !== ""
            ? Number(deathLunarMonth)
            : null,
        death_lunar_day:
          isDeceased && deathLunarDay !== ""
            ? Number(deathLunarDay)
            : null,
        is_deceased: isDeceased,
        is_in_law: dauReMoi,
        birth_order: birthOrder === "" ? null : Number(birthOrder),
        generation: doiMoi,
        other_names: otherNames || null,
        note: note || null,
      };

      let currentPersonId = savedId.current;

      // For a new member, we must insert first to get the ID for the avatar filename
      if (!currentPersonId) {
        newId.current ||= crypto.randomUUID();
        const { data: newPerson, error: createError } = await supabase
          .from("persons")
          .upsert({ id: newId.current, ...personData })
          .select()
          .single();
        if (createError) throw createError;
        currentPersonId = newPerson.id;
        savedId.current = currentPersonId;
      } else {
        // Không ghi đè ô chưa sửa bằng dữ liệu cũ lúc mở hộp thoại.
        // Ngày sinh, ngày mất đi theo cả nhóm để không ghép thành ngày sai.
        const edited = (key: string) =>
          unsure.current.has(key) ||
          personData[key as keyof typeof personData] !==
          (lastSaved.current[key as keyof Person] ?? null);
        const group = (key: string) =>
          key === "is_deceased" ? "death"
            : key === "birth_order" ? null
              : (/^(birth|death)_/.exec(key)?.[1] ?? null);
        const keys = Object.keys(personData);
        const groups = new Set(keys.filter(edited).map(group));
        groups.delete(null);
        const patch = Object.fromEntries(Object.entries(personData).filter(
          ([key]) => edited(key) || groups.has(group(key)),
        ));
        const table = supabase.from("persons");
        const query = Object.keys(patch).length
          ? table.update(patch).select("id")
          : table.select("id");
        for (const key of Object.keys(patch)) unsure.current.add(key);
        const { error: updateError } = await query.eq("id", currentPersonId).single();
        if (updateError) throw updateError;
        unsure.current.clear();
      }

      lastSaved.current = personData;

      if (than && !daNoi) {
        failure = "Đã lưu hồ sơ, chưa nối được với người thân. Hãy bấm Lưu lại.";
        const type = vai === "con" ? "biological_child" : "marriage";
        const { error } = await supabase.from("relationships").upsert(
          [than.id, ...(chaMeKia && chaMeKia !== "chua-ro" ? [chaMeKia] : [])].map(
            (id) => ({ person_a: id, person_b: currentPersonId, type }),
          ),
          { onConflict: "person_a,person_b,type", ignoreDuplicates: true },
        );
        if (error) throw error;
        setDaNoi(true);
      }

      // Upsert private data (only if admin and currentPersonId exists)
      if (isAdmin && currentPersonId) {
        failure =
          "Đã lưu hồ sơ, chưa lưu được thông tin riêng. Hãy bấm Lưu lại.";
        const normalizedData = {
          phone_number: phoneNumber?.trim() || null,
          occupation: occupation?.trim() || null,
          current_residence: currentResidence?.trim() || null,
        };

        const hasData =
          normalizedData.phone_number ||
          normalizedData.occupation ||
          normalizedData.current_residence;

        const fields = Object.keys(normalizedData) as (keyof typeof normalizedData)[];
        const dirty = fields.filter((key) =>
          unsure.current.has(key) || savedPrivate.current[key] !== normalizedData[key]);
        if (dirty.length) {
          for (const key of dirty) unsure.current.add(key);
          const table = supabase.from("person_details_private");
          const query = hasData
            ? table.upsert({
                person_id: currentPersonId,
                ...Object.fromEntries(dirty.map((key) => [key, normalizedData[key]])),
              })
            : table.delete().eq("person_id", currentPersonId);
          // Xóa trắng cũng không được xóa ô vừa được nhập ở nơi khác.
          if (!hasData) {
            for (const key of fields) {
              const old = savedPrivate.current[key];
              if (old === null) query.is(key, null);
              else query.eq(key, old);
            }
          }
          const { error } = await query.select("person_id").single();
          if (error) throw error;
          savedPrivate.current = normalizedData;
          for (const key of dirty) unsure.current.delete(key);
        }
      }
      // Giữ đường dẫn cũ cho đến khi cả hồ sơ và thông tin riêng đã lưu.
      if (avatarFile || removeAvatar) {
        failure = "Đã lưu hồ sơ, chưa cập nhật được ảnh. Hãy bấm Lưu lại.";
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
      setError(failure);
    } finally {
      saving.current = false;
      onBusy?.(false);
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
    generation: doiMoi,
    is_deceased: isDeceased,
    avatar_url: avatarPreview,
  };
  return (
    <form
      method="post"
      onSubmit={handleSubmit}
      aria-busy={loading}
      onChange={() => {
        markChanged();
      }}
      className="grid grid-cols-1 gap-6 wrap-anywhere [&_input]:scroll-my-32 [&_select]:scroll-my-32 [&_textarea]:scroll-my-32"
    >
      {dialog}
      {giaPha && !isEditing && (
        <section inert={loading || daNoi}>
          <h3 className="tieu-muc">Người thân trong họ</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="nhan" htmlFor={prefix + "-vai"}>
                Người mới là
              </label>
              <select
                id={prefix + "-vai"}
                className="o-nhap"
                value={vai}
                onChange={(e) => {
                  const role = e.target.value as typeof vai;
                  setVai(role);
                  chonThan(role === "sau" ? null : thanId, role);
                }}
              >
                <option value="con">Con của</option>
                <option value="vo-chong">Vợ hoặc chồng của</option>
                <option value="sau">Nối sau</option>
              </select>
            </div>
            {vai !== "sau" && (
              <div className="min-w-0 self-end" onKeyDown={(e) => {
                if (e.key === "Enter" && e.target instanceof HTMLInputElement)
                  e.preventDefault();
              }}>
                <PersonSelector
                  persons={giaPha.persons}
                  selectedId={thanId}
                  onSelect={(id) => chonThan(id)}
                  label=""
                  className="w-full"
                />
              </div>
            )}
            {banDoi.length > 0 && (
              <div className="min-w-0">
                <label className="nhan" htmlFor={prefix + "-kia"}>
                  {than?.gender === "male"
                    ? "Mẹ"
                    : than?.gender === "female"
                      ? "Cha"
                      : "Cha hoặc mẹ còn lại"}
                </label>
                <select
                  id={prefix + "-kia"}
                  className="o-nhap"
                  value={chaMeKia}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (than && birthOrder === nextOrder(than, banDoi.find((p) => p.id === chaMeKia)))
                      setBirthOrder(nextOrder(than, banDoi.find((p) => p.id === id)));
                    setChaMeKia(id);
                  }}
                >
                  <option value="">Chọn người</option>
                  {banDoi.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                  <option value="chua-ro">Chưa rõ</option>
                </select>
              </div>
            )}
            {than && doiMoi != null && (
              <p className="self-end min-h-12 flex items-center">
                <span>
                  Đời <b>{doiMoi}</b>
                  {dauReMoi && (gender === "male" ? " · Con rể" : gender === "female" ? " · Con dâu" : " · Dâu rể")}
                </span>
              </p>
            )}
          </div>
        </section>
      )}
      <section inert={loading}>
        <h3 className="tieu-muc">Thông tin chung</h3>
        <p className="mb-4">Để trống nếu không rõ.</p>
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <ChanDung person={portrait} className="[--co:5rem]" />
          <label
            htmlFor={prefix + "-avatar"}
            className="chon-tep nut border-(--lua-vien)"
          >
            <input
              id={prefix + "-avatar"}
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              disabled={loading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  if (
                    !/^image\/(png|jpeg|gif|webp)$/.test(file.type) ||
                    file.size > 2 * 1024 * 1024
                  ) {
                    e.target.value = "";
                    setError("Hãy chọn ảnh PNG, JPG, GIF hoặc WebP tối đa 2 MB.");
                    return;
                  }
                  setError(null);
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
                markChanged();
                setRemoveAvatar(true);
                setAvatarFile(null);
                setAvatarPreview(null);
              }}
            >
              Dùng hình tượng trưng
            </button>
          )}
          <span className="text-base">
            {avatarFile?.name || "PNG, JPG, GIF, WebP · tối đa 2 MB"}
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
              onChange={(e) => {
                const guess = gioiTheoTen(e.target.value);
                if (!isEditing && guess && !gioiTheoTen(fullName))
                  setGender(guess);
                setFullName(e.target.value);
              }}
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
          {!than && (<label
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
          </label>)}
          {!dauReMoi && <div className="min-w-0">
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
          </div>}
          {!than && <div className="min-w-0">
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
          </div>}
        </div>
      </section>
      <section inert={loading}>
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
              onChange={(e) => setIsDeceased(e.target.checked)}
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
      <div inert={loading} className="min-w-0">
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
        <section inert={loading}>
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
            onClick={async () => {
              if (
                !onCancel && changed.current &&
                !(await ask({
                  ten: "Bỏ các thay đổi chưa lưu?",
                  nut: "Bỏ thay đổi",
                }))
              )
                return;
              if (onCancel) onCancel();
              else router.back();
            }}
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
