// WEB=http://127.0.0.1:<cổng next start> và máy chủ họ Nguyễn ở cổng 4328.
import { accounts } from "../xem-thu/du-lieu.mjs";
import { can, cayMau, chay, dangNhap, kiem, mo, nut, thay } from "./chung.mjs";

await chay(async trang => {
  const p = await trang();
  const web = new URL(process.env.WEB ?? "http://127.0.0.1:3100").origin;
  const ds = "/dashboard/members";
  const loiAnh = new Set();
  p.on("response", r => {
    if (r.request().resourceType() === "image" && r.status() >= 400)
      loiAnh.add(new URL(r.url()).pathname);
  });
  p.on("requestfailed", r => {
    if (r.resourceType() === "image" && r.failure()?.errorText !== "net::ERR_ABORTED")
      loiAnh.add(new URL(r.url()).pathname);
  });
  async function anh() {
    const so = await p.evaluate(async () => {
      const imgs = [...document.images];
      await Promise.all(imgs.map(async i => {
        i.loading = "eager";
        await i.decode();
        if (!i.naturalWidth) throw new Error("Ảnh trống");
      }));
      return imgs.length;
    });
    if (p.url() !== web + "/") can(so, "Không có ảnh để kiểm");
    return so + " ảnh";
  }

  await kiem(p, "Header bảo mật", async () => {
    const r = await p.goto(web + "/login");
    can(r?.ok(), "Không mở được trang đăng nhập");
    const h = r.headers();
    for (const [key, value] of Object.entries({
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "same-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "x-robots-tag": "noindex, nofollow, noarchive",
    })) can(h[key] === value, "Sai hoặc thiếu " + key);
    can(/\bno-store\b/.test(h["cache-control"]), "Thiếu no-store");
  });
  await kiem(p, "/robots.txt", async () => {
    const r = await p.request.get(web + "/robots.txt", { maxRedirects: 0 });
    const s = await r.text();
    can(r.ok() && /^User-agent: \*\s+Allow: \/\s*$/im.test(s), "Sai chỉ thị robots");
  });
  const loi404 = p.getByRole("heading", { name: "Không tìm thấy trang này" });
  for (const path of ["/setup", "/duong-dan-khong-ton-tai"]) {
    await kiem(p, "404 " + path, async () => {
      const r = await p.goto(web + path);
      can(r?.status() === 404 && p.url() === web + path, "HTTP " + r?.status());
      await thay(loi404);
    });
  }
  await kiem(p, "Ảnh trang đầu", async () => {
    await mo(p, "/");
    return anh();
  });

  let id;
  if (!await kiem(p, "Đăng nhập quản trị trên bản thử", async () => {
    id = (await cayMau(p)).id("Nguyễn Văn Cẩn");
    await dangNhap(p, "admin");
    await mo(p, ds + "?view=hall");
    await thay(p.locator(`[data-person="${id}"]`));
  })) return;

  await kiem(p, "Server Action đổi và trả lại vai trò", async () => {
    const path = "/dashboard/users";
    const vai = p.getByLabel("Vai trò của " + accounts.member.email, { exact: true });
    async function doi(role) {
      const [r] = await Promise.all([
        p.waitForResponse(r => r.url() === web + path && r.request().method() === "POST" &&
          !!r.request().headers()["next-action"]),
        vai.selectOption(role),
      ]);
      can(r.ok(), "HTTP " + r.status());
      await thay(p.getByText("Đã đổi vai trò.", { exact: true }));
      await mo(p, path);
      can(await vai.inputValue() === role, "Tải lại thấy sai vai trò " + role);
    }
    await mo(p, path);
    can(await vai.inputValue() === "member", "Sai vai trò ban đầu");
    try {
      await doi("editor");
    } finally {
      await mo(p, path);
      if (await vai.inputValue() === "editor") await doi("member");
      can(await vai.inputValue() === "member", "Chưa trả lại vai trò");
    }
  });

  for (const view of ["list", "hall"]) {
    await kiem(p, (view === "list" ? "Danh sách" : "Cây") + " → hồ sơ → Back", async () => {
      await mo(p, ds + (view === "list" ? "?view=list&doi=2" : "?view=hall"));
      const nguoi = view === "list" ? nut(p, /Nguyễn Văn Cẩn/) : p.locator(`[data-person="${id}"]`);
      await thay(nguoi);
      const truoc = p.url();
      await nguoi.click();
      const thu = p.getByRole("dialog", { name: "Nguyễn Văn Cẩn", exact: true });
      await thay(thu);
      can(new URL(p.url()).searchParams.get("memberModalId") === id, "Sai mã hồ sơ");
      await anh();
      await p.goBack();
      await p.waitForURL(truoc);
      await thu.waitFor({ state: "hidden" });
      await thay(nguoi);
    });
  }
  await kiem(p, "Mã hồ sơ sai", async () => {
    // Next có thể đã gửi HTTP 200 khi trang con đang tải.
    await p.goto(web + ds + "/sai-ma");
    await thay(loi404);
  });
  await kiem(p, "Mã người sai trên cây", async () => {
    await mo(p, ds + "?view=hall&id=sai-ma&memberModalId=sai-ma");
    const hop = p.getByRole("dialog");
    await thay(hop.getByText("Không thể tải thông tin thành viên."));
    await nut(hop, "Đóng").click();
    await hop.waitFor({ state: "hidden" });
    await thay(p.locator(`[data-person="${id}"]`));
  });
  await kiem(p, "Ảnh trên các trang", () => can(!loiAnh.size, [...loiAnh].join(", ")));
});
