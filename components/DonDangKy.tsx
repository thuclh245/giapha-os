"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminUserData, Person, Relationship } from "@/types";
import { giaDinh, khopDangKy } from "@/utils/khop-dang-ky";
import { gioiTheoTen } from "@/utils/thu-bac";
import { getLineageBranch } from "@/utils/lineage";
import { useUser } from "./UserProvider";
import { useXacNhan } from "./chung/HopThoai";
import ChanDung from "./chung/ChanDung";
import PersonSelector from "./PersonSelector";
import s from "./tai-khoan.module.css";

export default function DonDangKy({
  d,
  people,
  links,
  users,
  reject,
  disabled,
}: {
  d: AdminUserData;
  people: Person[];
  links: Relationship[];
  users: AdminUserData[];
  reject: () => void;
  disabled: boolean;
}) {
  const { matches, relatives, loose } = khopDangKy(d, people, links);
  const [manual, change] = useState(false),
    [chosen, choose] = useState<string | null>(null),
    [picked, setGender] = useState<string | null>(null),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  const [ask, dialog] = useXacNhan();
  const { supabase } = useUser();
  const router = useRouter();
  const add = !manual && !matches.length;
  const choices = add ? relatives : matches;
  const selected = manual
    ? people.find((p) => p.id === chosen)
    : choices.length === 1
      ? choices[0]
      : choices.find((p) => p.id === chosen);
  const taken = (id: string) => users.some((u) => u.person_id === id);
  const duplicate = selected && !add && taken(selected.id);
  const child = d.vai === "con";
  // Tự chọn khi chắc, người duyệt vẫn sửa được.
  const gender =
    picked ??
    gioiTheoTen(d.ho_ten ?? "") ??
    (!child && selected?.gender === "male"
      ? "female"
      : !child && selected?.gender === "female"
        ? "male"
        : "");
  function describe(p: Person) {
    const { parents, partners } = giaDinh(p.id, people, links);
    const mother = parents.find((q) => q.gender === "female"),
      father = parents.find((q) => q.gender === "male");
    const grand =
      father &&
      giaDinh(father.id, people, links).parents.find(
        (q) => q.gender === "male",
      );
    const branch = getLineageBranch(p);
    return (
      <span>
        <b>{p.full_name}</b>
        {p.generation && " · Đời " + p.generation}
        {branch && " · Chi " + branch}
        {mother && <small>Mẹ là <b>{mother.full_name}</b></small>}
        {grand && <small>Ông nội <b>{grand.full_name}</b></small>}
        {partners.length > 0 && (
          <small>Vợ/chồng <b>{partners.map((q) => q.full_name).join(", ")}</b></small>
        )}
        {!add && taken(p.id) && <small>Đã có tài khoản</small>}
      </span>
    );
  }
  async function approve() {
    if (!selected || duplicate || busy) return;
    if (
      add &&
      !(await ask({
        ten: "Thêm vào cây và duyệt?",
        noi:
          d.ho_ten +
          " · " +
          (child ? "Con ông " : "Vợ/chồng của ") +
          selected.full_name,
        nut: "Thêm và duyệt",
      }))
    )
      return;
    wait(true);
    report("");
    try {
      const { error } = add
        ? await supabase.rpc("them_va_duyet", {
            target_user_id: d.id,
            lien_quan_id: selected.id,
            gioi_tinh: gender,
          })
        : await supabase.rpc("duyet_dang_ky", {
            target_user_id: d.id,
            target_person_id: selected.id,
          });
      if (error) {
        report(
          error.message.includes("tài khoản") || error.message.includes("còn chờ")
            ? error.message
            : "Không duyệt được. Hãy thử lại.",
        );
        wait(false);
      } else router.refresh();
    } catch {
      report("Mất kết nối. Hãy kiểm tra lại đơn đăng ký.");
      wait(false);
    }
  }
  return (
    <article className={s.don}>
      {dialog}
      <div>
        <b className={s.ten}>{d.ho_ten}</b>
        <small>
          {child ? "Con ông " : "Vợ/chồng của "}
          <b>{d.ten_lien_quan}</b>
        </small>
        <small>{d.email}</small>
        <button
          className={"nut " + s["chon-khac"]}
          disabled={busy}
          onClick={() => {
            change(!manual);
            choose(null);
            report("");
          }}
        >
          {manual ? "Trở lại gợi ý" : "Chọn người khác"}
        </button>
      </div>
      <div inert={busy}>
        {manual ? (
          <PersonSelector
            persons={people}
            selectedId={chosen}
            label="Chọn người khác"
            onSelect={choose}
          />
        ) : (
          <>
            <strong className="loi">
              {loose && choices.length > 0 ? "Gần giống · " : ""}
              {add
                ? choices.length
                  ? child
                    ? "Kiểm tra tên bố"
                    : "Kiểm tra tên vợ hoặc chồng"
                  : "Không tìm thấy hồ sơ khớp"
                : matches.length === 1
                  ? "Khớp một người"
                  : "Trùng tên, chọn đúng người"}
            </strong>
            {choices.length > 1 && (
              <div className={s["hai-nguoi"]}>
                {choices.map((p) => (
                  <label key={p.id}>
                    <input
                      type="radio"
                      name={d.id}
                      checked={chosen === p.id}
                      disabled={!add && taken(p.id)}
                      onChange={() => choose(p.id)}
                    />
                    {describe(p)}
                  </label>
                ))}
              </div>
            )}
          </>
        )}
        {selected && (manual || choices.length === 1) && (
          <div className={s.khop}>
            <ChanDung person={selected} />
            {describe(selected)}
          </div>
        )}
        {add && choices.length > 0 && (
          <select
            aria-label="Giới tính người mới"
            className="o-nhap"
            value={gender}
            onChange={(e) => setGender(e.target.value)}
          >
            <option value="">Chọn giới tính</option>
            <option value="male">Nam</option>
            <option value="female">Nữ</option>
            <option value="other">Khác</option>
          </select>
        )}
        {error && (
          <p className="loi" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className={s.viec}>
        {(!add || choices.length > 0) && (
          <button
            className="nut chinh"
            disabled={
              disabled || busy || !selected || duplicate || (add && !gender)
            }
            onClick={approve}
          >
            {busy ? "Đang duyệt…" : add ? "Thêm và duyệt" : "Duyệt"}
          </button>
        )}
        <button className="nut" disabled={disabled || busy} onClick={reject}>
          Từ chối
        </button>
      </div>
    </article>
  );
}
