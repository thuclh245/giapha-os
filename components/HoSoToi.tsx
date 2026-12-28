"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Person } from "@/types";
import { getLineageBranch } from "@/utils/lineage";
import { useUser } from "./UserProvider";
import ChanDung from "./chung/ChanDung";
import s from "./tai-khoan.module.css";

const fields = {
  other_names: "Tên khác",
  occupation: "Nghề nghiệp",
  current_residence: "Nơi ở",
  phone_number: "Số điện thoại",
} as const;
export default function HoSoToi({
  person: p,
  parents,
  partners,
}: {
  person: Person;
  parents: string;
  partners: string;
}) {
  const { supabase } = useUser();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [photo, change] = useState<File | null>(),
    [preview, show] = useState(p.avatar_url),
    [saved, remember] = useState(p.avatar_url),
    [busy, wait] = useState(false),
    [message, report] = useState("");
  // Bản đã lưu gần nhất, để chỉ gửi ô vừa sửa.
  const luu = useRef<Record<string, string | number | null>>({
    birth_day: p.birth_day,
    birth_month: p.birth_month,
    birth_year: p.birth_year,
    ...Object.fromEntries(
      (Object.keys(fields) as (keyof typeof fields)[]).map((k) => [k, p[k]?.trim() || null]),
    ),
  });
  // Ô đã gửi mà chưa rõ kết quả thì lần sau phải gửi lại.
  const cho = useRef(new Set<string>());
  useEffect(
    () => () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const branch = getLineageBranch(p);
  const birth = [p.birth_day, p.birth_month, p.birth_year]
    .join("/")
    .replace(/^\/\//, "");
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const date = String(form.get("birth")).replace(/\s/g, "");
    if (
      date &&
      !/^\d{0,2}\/\d{0,2}\/\d{0,4}$/.test(date) &&
      !/^\d{4}$/.test(date)
    )
      return report("Nhập ngày/tháng/năm hoặc năm sinh.");
    const [birth_day, birth_month, birth_year] = (
      date.includes("/") ? date.split("/") : ["", "", date]
    ).map((v) => (v ? Number(v) : null));
    // Dùng năm nhuận khi chỉ biết ngày và tháng.
    const lastDay = birth_month
      ? new Date(Date.UTC(birth_year ?? 2000, birth_month, 0)).getUTCDate()
      : 31;
    if (
      (date && !birth_day && !birth_month && !birth_year) ||
      birth_year === 0 ||
      (birth_month !== null && (birth_month < 1 || birth_month > 12)) ||
      (birth_day !== null && (birth_day < 1 || birth_day > lastDay))
    )
      return report("Ngày sinh không hợp lệ. Hãy kiểm tra lại.");
    const moi: Record<string, string | number | null> = {
      birth_day,
      birth_month,
      birth_year,
    };
    for (const name of Object.keys(fields))
      moi[name] = String(form.get(name)).trim() || null;
    const khac = (k: string) => cho.current.has(k) || moi[k] !== (luu.current[k] ?? null);
    const ngay = Object.keys(moi).some((k) => k.startsWith("birth_") && khac(k));
    const payload = Object.fromEntries(
      Object.entries(moi).filter(([k]) => (k.startsWith("birth_") ? ngay : khac(k))),
    );
    const storage = supabase.storage.from("avatars");
    let uploaded = "";
    wait(true);
    report("");
    try {
      // Tab khác có thể đã đăng nhập tài khoản khác trong lúc mở biểu mẫu.
      const { data: current, error: readError } = await supabase.rpc("ho_so_cua_toi");
      if (readError || current?.id !== p.id)
        return report("Hãy tải lại trang để kiểm tra hồ sơ.");
      let next = saved;
      if (photo) {
        const ext = photo.type.split("/")[1];
        const path = p.id + "/" + crypto.randomUUID() + "." + ext;
        const { error } = await storage.upload(path, photo);
        if (error) return report("Không tải được ảnh.");
        uploaded = path;
        next = storage.getPublicUrl(path).data.publicUrl;
      } else if (photo === null) next = null;
      if (next !== saved) payload.avatar_url = next;
      for (const k of Object.keys(moi)) if (k in payload) cho.current.add(k);
      const { error, status } = await supabase.rpc("sua_ho_so_cua_toi", { payload });
      if (error) {
        // Khi mất phản hồi, hồ sơ có thể đã trỏ đến ảnh mới.
        if (!status || status >= 500)
          return report("Mất kết nối. Hãy kiểm tra lại hồ sơ.");
        if (uploaded && (await storage.remove([uploaded])).error)
          return report("Không lưu được hồ sơ và không gỡ được ảnh vừa tải.");
        return report(
          error.message.includes("Ảnh")
            ? "Ảnh không hợp lệ."
            : error.message.includes("sinh")
              ? error.message
              : "Không lưu được hồ sơ.",
        );
      }
      luu.current = moi;
      cho.current.clear();
      remember(next);
      show(next);
      change(undefined);
      report("Đã lưu hồ sơ.");
      router.refresh();
      const base = storage.getPublicUrl("").data.publicUrl;
      if (saved && saved !== next && saved.startsWith(base + p.id + "/")) {
        const path = saved.slice(base.length).split(/[?#]/)[0];
        if (!/^[\w-]+\/[\w.-]+$/.test(path)) return;
        const { data, error } = await supabase
          .from("persons")
          .select("id")
          .eq("avatar_url", saved)
          .limit(1);
        if (
          error ||
          (data?.length === 0 && (await storage.remove([path])).error)
        )
          report("Đã lưu hồ sơ. Không gỡ được ảnh cũ.");
      }
    } catch {
      report("Mất kết nối. Hãy kiểm tra lại hồ sơ.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className={s.toi}>
      <section className={"the-lua " + s.mat}>
        <ChanDung person={{ ...p, avatar_url: preview }} />
        <h2>{p.full_name}</h2>
        <p>
          {[p.generation && "Đời " + p.generation, branch && "Chi " + branch]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <input
          hidden
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (
              f.size > 2097152 ||
              !/^image\/(jpeg|png|gif|webp)$/.test(f.type)
            )
              return report("Chọn ảnh JPG, PNG, GIF hoặc WebP tối đa 2 MB.");
            report("");
            change(f);
            show(URL.createObjectURL(f));
          }}
        />
        <button
          className="nut"
          disabled={busy}
          onClick={() => file.current?.click()}
        >
          Đổi ảnh
        </button>
        {preview && (
          <div>
            <button
              className="nut"
              disabled={busy}
              onClick={() => {
                change(null);
                show(null);
                report("");
              }}
            >
              Dùng hình tượng trưng
            </button>
          </div>
        )}
      </section>
      <section className="the-lua">
        <form method="post" onSubmit={save} onChange={() => report("")}>
          <fieldset disabled={busy} className={s.hai}>
            <label>
              Ngày sinh
              <input
                name="birth"
                className="o-nhap"
                placeholder="Ngày / tháng / năm"
                defaultValue={birth}
              />
            </label>
            {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
              <label key={k}>
                {fields[k]}
                <input name={k} className="o-nhap" defaultValue={p[k] ?? ""} />
              </label>
            ))}
          </fieldset>
          <div className={s.khoa}>
            <span>Bố mẹ</span>
            <b>{parents}</b>
          </div>
          <div className={s.khoa}>
            <span>
              {p.gender === "male"
                ? "Vợ"
                : p.gender === "female"
                  ? "Chồng"
                  : "Vợ/chồng"}
            </span>
            <b>{partners}</b>
          </div>
          <p>Nếu tên hoặc quan hệ bị sai, hãy nhờ quản trị viên sửa giúp.</p>
          <p role="status" className="loi">
            {message}
          </p>
          <div className={s.hang}>
            <button disabled={busy} className="nut chinh">
              {busy ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
