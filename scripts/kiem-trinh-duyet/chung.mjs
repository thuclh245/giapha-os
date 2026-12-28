// WEB=http://127.0.0.1:3100 PLAYWRIGHT=/.../playwright RA=/tmp/anh node scripts/kiem-trinh-duyet/cay.mjs
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { accounts } from "../xem-thu/du-lieu.mjs";

const ten = basename(process.argv[1], ".mjs");
const ra = resolve(process.env.RA || "/tmp/kiem-trinh-duyet");
let web, so = 0;
const dangChay = new Map();
export const nut = (p, name) => p.getByRole("button", { name, exact: true });
export const thay = (loc) => loc.waitFor({ state: "visible" });
export function can(ok, msg) {
  if (!ok) throw new Error(msg);
}

function bao(ok, muc, detail = "") {
  if (!ok) process.exitCode = 1;
  let line = [ok ? "Đạt" : "Hỏng", ten, muc, detail].join(" ").trim();
  for (const { password } of Object.values(accounts))
    line = line.replaceAll(password, "***");
  console.log(line.replace(/\s+/g, " ").slice(0, 600));
}

async function hong(p, muc, msg) {
  const path = resolve(ra, `${ten}-${process.pid}-${++so}.png`);
  const anh = await p.screenshot({
    path, timeout: 2000, mask: [p.locator('input[name="password"]')],
  }).then(() => path, () => "không chụp được ảnh");
  bao(false, muc, anh + " " + msg);
}

export async function kiem(p, muc, test) {
  dangChay.set(p, muc);
  try {
    bao(true, muc, await test());
    return true;
  } catch (e) {
    await hong(p, muc, e.message);
    return false;
  } finally {
    dangChay.delete(p);
  }
}

export async function mo(p, path, dich = path.split("?")[0]) {
  const r = await p.goto(web + path);
  can(r?.ok(), "HTTP " + r?.status());
  await p.waitForURL(u => u.origin === web && u.pathname === dich);
  await p.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

export async function dangNhap(p, vai, sai = false) {
  const { email, password } = accounts[vai];
  await mo(p, "/login");
  await p.getByLabel("Email", { exact: true }).fill(email);
  await p.getByLabel("Mật khẩu", { exact: true }).fill(password + (sai ? "-sai" : ""));
  await nut(p, "Đăng nhập").click();
  if (sai) {
    await thay(p.getByRole("alert").filter({ hasText: "Email hoặc mật khẩu không đúng." }));
    can(new URL(p.url()).pathname === "/login", "Vẫn đăng nhập được");
  } else {
    await p.waitForURL(web + "/dashboard");
    await thay(p.locator('summary[aria-label="Tài khoản"]'));
  }
}

export async function cayMau(p) {
  const r = await p.request.post("http://127.0.0.1:4328/rest/v1/rpc/gia_pha_cong_khai",
    { data: {}, maxRedirects: 0, timeout: 4000 });
  can(r.ok(), "Không đọc được cây xem thử");
  const data = await r.json();
  const id = name => data.persons.find(x => x.full_name === name)?.id;
  can(id("Nguyễn Văn Tín") && id("Nguyễn Gia Bảo"), "Cần máy chủ xem thử với họ Nguyễn bịa");
  return { ...data, id };
}

export async function chay(run) {
  let browser;
  const timer = setTimeout(async () => {
    if (!dangChay.size) bao(false, "Quá 56 giây");
    await Promise.all([...dangChay].map(([p, muc]) => hong(p, muc, "Quá 56 giây")));
    process.exit(1);
  }, 56000);
  try {
    const raw = process.env.WEB ?? "http://127.0.0.1:3100";
    can(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(raw),
      "WEB chỉ nhận 127.0.0.1 hoặc localhost");
    web = new URL(raw).origin;
    can(process.env.PLAYWRIGHT, "Thiếu đường dẫn module PLAYWRIGHT");
    const entry = createRequire(import.meta.url).resolve(resolve(process.env.PLAYWRIGHT));
    const pw = await import(pathToFileURL(entry).href);
    const chromium = pw.chromium ?? pw.default?.chromium;
    can(chromium, "Module PLAYWRIGHT không có Chromium");
    await mkdir(ra, { recursive: true });
    browser = await chromium.launch({ timeout: 8000, args: [
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
    ] });
    const trang = async (width = 1440) => {
      const p = await browser.newPage({
        viewport: { width, height: width === 360 ? 640 : 900 },
        reducedMotion: "reduce", hasTouch: true, serviceWorkers: "block",
      });
      p.setDefaultTimeout(3500);
      p.setDefaultNavigationTimeout(9000);
      await p.context().route("**/*", route => {
        const u = new URL(route.request().url());
        return [web, "http://127.0.0.1:4328"].includes(u.origin)
          ? route.continue() : route.abort("blockedbyclient");
      });
      return p;
    };
    await run(trang);
  } catch (e) {
    bao(false, "Không chạy được", e.message);
  } finally {
    await browser?.close();
    clearTimeout(timer);
  }
}
