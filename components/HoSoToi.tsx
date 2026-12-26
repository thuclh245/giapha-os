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
  useEffect(
    () => () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const branch = getLineageBranch(p);
  const birth = [p.birth_day, p.birth_month, p.birth_year]
    .join("/")
    .replace(/^\/\/$/, "");
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
    const payload: Record<string, string | number | null> = {
      birth_day,
      birth_month,
      birth_year,
    };
    for (const name of Object.keys(fields))
      payload[name] = String(form.get(name)).trim() || null;
    const storage = supabase.storage.from("avatars");
    let uploaded = "";
    wait(true);
    report("");
    try {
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
      const { error } = await supabase.rpc("sua_ho_so_cua_toi", { payload });
      if (error) {
        if (uploaded) await storage.remove([uploaded]);
        return report(
          error.message.includes("Ảnh")
            ? "Ảnh không hợp lệ."
            : error.message.includes("sinh")
              ? error.message
              : "Không lưu được hồ sơ.",
        );
      }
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
          !error &&
          data?.length === 0 &&
          (await storage.remove([path])).error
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
        <form onSubmit={save} onChange={() => report("")}>
          <div className={s.hai}>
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
          </div>
          <div className={s.khoa}>
            Bố mẹ<b>{parents}</b>
          </div>
          <div className={s.khoa}>
            {p.gender === "male"
              ? "Vợ"
              : p.gender === "female"
                ? "Chồng"
                : "Vợ/chồng"}
            <b>{partners}</b>
          </div>
          <p>Sai tên hay quan hệ, bạn nhờ người quản lý sửa giúp.</p>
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
