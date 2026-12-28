"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/utils/supabase/client";
import s from "@/app/login/login.module.css";

export default function LoginForm({
  demo,
  title,
  next,
}: {
  demo: { email?: string; password?: string } | null;
  title: string;
  next: string;
}) {
  const [signup, toggle] = useState(false),
    [vai, role] = useState("con"),
    [show, reveal] = useState(false),
    [busy, wait] = useState(false),
    [error, report] = useState(""),
    [sent, finish] = useState<"email" | "session">();
  const [name, setName] = useState("");
  const [relatives, setRelatives] = useState<Record<string, string>>({});
  const [loginEmail, setLoginEmail] = useState(demo?.email ?? "");
  const [signupEmail, setSignupEmail] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const credentials = {
      email: read("email"),
      password: String(form.get("password")),
    };
    wait(true);
    report("");
    let navigating = false;
    try {
      const db = createClient();
      const auth = db.auth;
      if (signup) {
        const data = {
          vai,
          ho_ten: read("ho_ten"),
          ten_lien_quan: read("ten_lien_quan"),
        };
        if (!data.ho_ten || !data.ten_lien_quan)
          return report("Hãy nhập đủ họ tên.");
        const result = await auth.signUp({ ...credentials, options: { data } });
        if (result.error)
          return report(
            "Không gửi được đăng ký. Hãy kiểm tra email và mật khẩu.",
          );
        finish(result.data.session ? "session" : "email");
      } else {
        const result = await auth.signInWithPassword(credentials);
        if (result.error) {
          if (result.error.code === "email_not_confirmed")
            return report("Hãy mở email để xác nhận tài khoản.");
          if (result.error.code === "invalid_credentials")
            return report("Email hoặc mật khẩu không đúng.");
          return report("Không đăng nhập được. Hãy thử lại sau.");
        }
        let destination = next;
        if (next !== "/dashboard") {
          const { data } = await db
            .from("profiles")
            .select("is_active")
            .eq("id", result.data.user.id)
            .maybeSingle();
          if (!data?.is_active) destination = "/dashboard";
        }
        window.location.replace(destination);
        navigating = true;
      }
    } catch {
      report("Không kết nối được. Hãy thử lại.");
    } finally {
      if (!navigating) wait(false);
    }
  }
  if (sent)
    return (
      <section className={s.cho}>
        <Image
          className={s.sen}
          src="/giao-dien/pha-he/sen.webp"
          alt=""
          width={144}
          height={120}
        />
        <h2>Đã gửi đăng ký</h2>
        {sent === "email" && <p>Hãy mở email để xác nhận tài khoản.</p>}
        <p>
          Bạn có thể xem cây gia phả trong lúc chờ duyệt. Khi được duyệt, bạn
          có thể sửa hồ sơ của mình.
        </p>
        <Image
          className={s.ngan}
          src="/giao-dien/pha-he/cuon-thu/ngan-2.webp"
          alt=""
          width={256}
          height={24}
        />
        <Link href="/dashboard/members">Xem cây gia phả</Link>
      </section>
    );
  return (
    <section>
      <h1 className={s.ten}>
        <Link href="/">{title}</Link>
      </h1>
      <p className={s.loi}>
        {signup
          ? "Đăng ký để bổ sung thông tin của mình."
          : "Mời con cháu về thăm nhà."}
      </p>
      {signup && (
        <div className={s.chon} role="group" aria-label="Bạn là">
          {["con", "dau_re"].map((v) => (
            <button
              key={v}
              disabled={busy}
              aria-pressed={vai === v}
              onClick={() => role(v)}
            >
              {v === "con" ? "Con cháu" : "Dâu, rể"}
            </button>
          ))}
        </div>
      )}
      <form key={String(signup)} method="post" onSubmit={submit}>
        {signup && (
          <>
            <label>
              Họ và tên
              <input
                className="o-nhap"
                name="ho_ten"
                value={name}
                onChange={(e) => setName(e.target.value)}
                readOnly={busy}
                required
                maxLength={120}
              />
            </label>
            <label>
              {vai === "con" ? "Họ tên bố" : "Họ tên chồng hoặc vợ"}
              <input
                className="o-nhap"
                name="ten_lien_quan"
                value={relatives[vai] ?? ""}
                onChange={(e) =>
                  setRelatives({ ...relatives, [vai]: e.target.value })
                }
                readOnly={busy}
                required
                maxLength={120}
              />
            </label>
          </>
        )}
        <label>
          Email
          <input
            className="o-nhap"
            name="email"
            type="email"
            required
            readOnly={busy}
            value={signup ? signupEmail : loginEmail}
            onChange={(e) => {
              if (signup) setSignupEmail(e.target.value);
              else setLoginEmail(e.target.value);
            }}
          />
        </label>
        <div className={s.pass}>
          <label>
            Mật khẩu
            <input
              className="o-nhap"
              required
              name="password"
              readOnly={busy}
              type={show ? "text" : "password"}
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={signup ? 8 : undefined}
              placeholder={signup ? "Tối thiểu 8 ký tự" : ""}
              defaultValue={signup ? "" : demo?.password}
            />
          </label>
          <button type="button" onClick={() => reveal(!show)}>
            {show ? "Ẩn" : "Hiện"}
          </button>
        </div>
        {error && (
          <p className="loi" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy} className="nut chinh">
          {busy ? "Đang gửi…" : signup ? "Gửi đăng ký" : "Đăng nhập"}
        </button>
      </form>
      <p className={s.phu}>
        <button
          disabled={busy}
          onClick={() => {
            report("");
            toggle(!signup);
            reveal(false);
          }}
        >
          {signup ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
          <b>{signup ? "Đăng nhập" : "Đăng ký"}</b>
        </button>
        <br />
        <Link href="/dashboard">Xem gia phả không cần đăng nhập</Link>
      </p>
    </section>
  );
}
