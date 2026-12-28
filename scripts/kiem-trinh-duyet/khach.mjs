import { createHash } from "node:crypto";
import { accounts, seed } from "../xem-thu/du-lieu.mjs";
import { can, cayMau, chay, kiem, mo, nut, thay } from "./chung.mjs";

const mau = process.env.XEM_THU === "ho" ? null : seed();
const daDoc = new Map();
const ngaySinh = mau?.persons.filter(x => x.birth_day && x.birth_month && x.birth_year)
  .flatMap(({ birth_year: y, birth_month: m, birth_day: d }) => {
    const pad = n => String(n).padStart(2, "0");
    return [`${y}-${pad(m)}-${pad(d)}`, `${d}/${m}/${y}`, `${pad(d)}/${pad(m)}/${y}`];
  });
function rieng(body, tinh = false) {
  const s = body.replaceAll('\\"', '"').replace(/\\u([\da-f]{4})/gi, (_, n) =>
    String.fromCharCode(parseInt(n, 16)));
  const field = s.match(/"((?:birth|death|death_lunar)_(?:day|month|year)|other_names|avatar_url|occupation|current_residence)"\s*:\s*(?:\d+|"[^"]+)/i);
  if (field) return field[1];
  if (ngaySinh.some(date => s.includes(date))) return "ngày sinh";
  if (!tinh && /"phone_number"\s*:\s*(?:\d+|"[^"]+)/i.test(s)) return "phone_number";
  if (!tinh && /\b000000000[012]\b/.test(s)) return "số điện thoại";
  for (const { email, password } of Object.values(accounts))
    if (s.includes(email) || s.includes(password)) return "tài khoản";
  for (const r of mau.person_details_private)
    if (s.includes(r.occupation) || s.includes(r.current_residence)) return "nghề hoặc nơi ở";
  if (mau.persons.some(x => x.other_names && s.includes(x.other_names))) return "tên khác";
  if (mau.custom_events.some(x => [x.name, x.content, x.location].some(v => v && s.includes(v))))
    return "việc họ";
  if (s.includes("/giao-dien/xem-thu/") || mau.gallery_items.some(x => s.includes(x.title)))
    return "ảnh riêng";
}

async function xem(p, path, dich, ready) {
  const loi = new Set(), jobs = [];
  function doc(body, url) {
    // Các trang dùng chung nhiều gói JS lớn. Chỉ dùng lại kết quả khi nội dung trùng.
    const tinh = url.startsWith("/_next/static/");
    const hash = (tinh ? "t:" : "d:") + createHash("sha256").update(body).digest("hex");
    if (!daDoc.has(hash)) daDoc.set(hash, rieng(body, tinh));
    const key = daDoc.get(hash);
    if (key) loi.add("Lộ " + key + " trong " + url);
  }
  function response(r) {
    const url = new URL(r.url()).pathname;
    if (r.status() >= 400) loi.add(r.status() + " " + url);
    if (url.startsWith("/giao-dien/xem-thu/") ||
        new URL(r.url()).searchParams.get("url")?.includes("/giao-dien/xem-thu/"))
      loi.add("Tải ảnh riêng");
    if (r.status() >= 300 || r.status() === 204 || r.request().method() === "HEAD") return;
    if (/text|json|javascript|xml/.test(r.headers()["content-type"] ?? "") ||
        ["document", "xhr", "fetch"].includes(r.request().resourceType()))
      jobs.push(r.text().then(s => doc(s, url)).catch(() => loi.add("Không đọc được " + url)));
  }
  const listeners = {
    response,
    requestfailed: r => loi.add(r.failure()?.errorText + " " + new URL(r.url()).pathname),
    pageerror: e => loi.add(e.message),
    console: m => {
      if (m.type() === "error" || /hydrat|didn't match|did not match/i.test(m.text()))
        loi.add(m.text().slice(0, 150));
    },
  };
  for (const [k, f] of Object.entries(listeners)) p.on(k, f);
  try {
    await mo(p, path, dich);
    await thay(ready);
    await p.waitForLoadState("networkidle");
    const result = await p.evaluate(async () => {
      const imgs = Array.from(document.images);
      for (const i of imgs) i.loading = "eager";
      const bad = [];
      await Promise.all(imgs.map(async i => {
        try { await i.decode(); if (i.naturalWidth) return; } catch {}
        bad.push(i.currentSrc || i.src || i.alt);
      }));
      const root = document.documentElement;
      return { bad, n: imgs.length, overflow: root.scrollWidth - root.clientWidth };
    });
    if (result.overflow > 0) loi.add("Tràn " + result.overflow + "px");
    for (const src of result.bad) loi.add("Ảnh lỗi " + src);
    doc(await p.content(), "HTML");
    await Promise.all(jobs);
    can(!loi.size, [...loi].join(" · "));
    return "→ " + new URL(p.url()).pathname + ", " + result.n + " ảnh";
  } finally {
    for (const [k, f] of Object.entries(listeners)) p.off(k, f);
  }
}

await chay(async trang => {
  can(mau, "Dùng bộ dữ liệu bịa");
  const probe = await trang();
  let tree;
  if (!await kiem(probe, "Đọc cây công khai", async () => {
    tree = await cayMau(probe);
  })) return;
  const id = tree.id("Nguyễn Văn Tín");
  await kiem(probe, "Dữ liệu công khai", () => {
    const key = rieng(JSON.stringify(tree));
    can(!key, "RPC lộ " + key);
  });
  await probe.close();
  await Promise.all([360, 390, 768, 1440].map(async w => {
    const p = await trang(w);
    const link = p.getByRole("link", { name: "Vào gia phả" });
    const login = nut(p, "Đăng nhập");
    const pages = [
      ["/", link], ["/about", link, "/"], ["/login", login],
      ["/dashboard", p.getByLabel("Tìm tên người trong họ")],
      ["/dashboard/members", nut(p, /Nguyễn Văn Tín,/)],
      ["/dashboard/members?view=list", p.getByLabel("Tìm tên trong cả họ")],
      ["/dashboard/members/" + id, p.getByRole("dialog", { name: "Nguyễn Văn Tín" }), "/dashboard/members"],
      ["/dashboard/events", nut(p, "Tháng sau")],
      ["/dashboard/kinship", nut(p, "Bảng xưng hô")],
      ["/dashboard/stats", nut(p, "Các đời")],
      // Bản production khóa trang cài đặt, xem ban-that.mjs.
      ...((await p.request.get(new URL("/setup", process.env.WEB ?? "http://127.0.0.1:3100").href)).status() === 404
        ? [] : [["/setup", p.getByText("Tạo bảng trên Supabase")]]),
      ["/missing-db-config", p.getByText("Kết nối Supabase", { exact: true })],
      ...["users", "data", "lineage", "members/new", "members/" + id + "/edit",
        "toi", "gallery", "events/to-lich", "trinh-chieu", "members?chieu"].map(
        s => ["/dashboard/" + s, login, "/login"]),
    ];
    for (const [path, ready, dich] of pages)
      await kiem(p, w + "px " + path, () => xem(p, path, dich, ready));
    await p.close();
  }));
});
