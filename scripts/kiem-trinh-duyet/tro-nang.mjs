import { can, chay, kiem, mo, nut, thay } from "./chung.mjs";

// Chỉ đo nền phẳng. Bỏ qua ảnh, lớp phủ, chữ ẩn và màu ngoài sRGB.
function doTrang() {
  const min = 44;
  const nho = [], mo = [];
  let nut = 0, chu = 0, boQua = 0;
  function hien(el) {
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      !el.closest("[inert],nextjs-portal") && getComputedStyle(el).clipPath !== "inset(50%)";
  }
  for (const el of document.querySelectorAll('a[href],button,summary,input,select,textarea,[role="button"]')) {
    if (!hien(el) || el.matches(":disabled") || getComputedStyle(el).pointerEvents === "none") continue;
    if (el.closest("[data-family]")) continue;
    if (el.matches("a[href]") && getComputedStyle(el).display === "inline" &&
        [...el.parentElement.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.data.trim())) continue;
    const rects = [el, ...el.labels ?? []].map(x => x.getBoundingClientRect());
    // Liên kết chữ có lớp ::before phủ rộng hơn để dễ bấm.
    const phu = getComputedStyle(el, "::before");
    if (phu.content !== "none" && phu.position === "absolute" && phu.pointerEvents !== "none")
      rects.push({ width: parseFloat(phu.width), height: parseFloat(phu.height) });
    nut++;
    if (!rects.some(r => r.width >= min && r.height >= min)) {
      const { width, height } = rects[0];
      const ten = el.ariaLabel || el.innerText || el.placeholder || el.tagName;
      nho.push(ten.trim().slice(0, 38) + " " + width.toFixed(1) + "×" + height.toFixed(1));
    }
  }

  function rgb(value) {
    if (!/^rgba?\(/.test(value)) return null;
    const [r, g, b, a = 1] = value.match(/[\d.]+/g).map(Number);
    return [r, g, b, a];
  }
  const tron = (top, base) => base.map((c, i) => top[i] * top[3] + c * (1 - top[3]));
  function nen(el) {
    if (el.closest("[data-hall]")) return;
    const layers = [];
    for (let x = el; x; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (s.opacity !== "1" || s.filter !== "none" || s.mixBlendMode !== "normal") return;
      if (layers.at(-1)?.[3] === 1) continue;
      if (s.backgroundImage !== "none" || x.hasAttribute("data-family") ||
          ["::before", "::after"].some(k => getComputedStyle(x, k).backgroundImage !== "none")) return;
      const c = rgb(s.backgroundColor);
      if (!c) return;
      layers.push(c);
    }
    if (layers.at(-1)?.[3] !== 1) return;
    return layers.reduceRight((base, c) => tron(c, base), [0, 0, 0]);
  }
  function sang(c) {
    const [r, g, b] = c.map(v => v / 255).map(v =>
      v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const el = t.parentElement;
    if (!t.data.trim() || !hien(el) || el.closest("svg,:disabled,.sr-only,option")) continue;
    const s = getComputedStyle(el), bg = nen(el), fg = rgb(s.color);
    if (!bg || !fg || !fg[3]) { boQua++; continue; }
    const ratio = sang(tron(fg, bg)) / sang(bg);
    const contrast = Math.max(ratio, 1 / ratio);
    const large = parseFloat(s.fontSize) >= (Number(s.fontWeight) >= 700 ? 56 / 3 : 24);
    const need = large ? 3 : 4.5;
    chu++;
    if (contrast < need) mo.push(t.data.trim().slice(0, 38) + " " + contrast.toFixed(2) + "/" + need);
  }
  return { nho, mo, nut, chu, boQua, min };
}

await chay(async trang => {
  const p = await trang(390);
  const focus = async el => can(await el.evaluate(x => x === document.activeElement &&
    x.matches(":focus-visible")), "Tiêu điểm bàn phím sai chỗ");
  await kiem(p, "Tab, Shift+Tab và hiện mật khẩu bằng phím cách", async () => {
    await mo(p, "/login");
    const mail = p.getByLabel("Email", { exact: true });
    const pass = p.getByLabel("Mật khẩu", { exact: true });
    await mail.focus();
    await p.keyboard.press("Tab");
    await focus(pass);
    await p.keyboard.press("Shift+Tab");
    await focus(mail);
    await p.keyboard.press("Tab");
    await p.keyboard.press("Tab");
    await focus(nut(p, "Hiện"));
    await p.keyboard.press("Space");
    await thay(nut(p, "Ẩn"));
    can(await pass.getAttribute("type") === "text", "Mật khẩu vẫn bị ẩn");
  });
  await kiem(p, "Enter mở bảng, Esc trả tiêu điểm", async () => {
    await mo(p, "/dashboard/kinship");
    const btn = nut(p, "Bảng xưng hô");
    await btn.press("Enter");
    const hop = p.getByRole("dialog", { name: "Bảng xưng hô" });
    await thay(hop);
    can(await hop.evaluate(x => x.contains(document.activeElement)), "Tiêu điểm ngoài hộp");
    await p.keyboard.press("Escape");
    await hop.waitFor({ state: "hidden" });
    await focus(btn);
  });

  const cdp = await p.context().newCDPSession(p);
  let tong = 0;
  for (const path of ["/", "/login", "/dashboard", "/dashboard/members",
    "/dashboard/members?view=list", "/dashboard/events", "/dashboard/stats", "/dashboard/kinship"]) {
    if (!await kiem(p, "Mở " + path, async () => {
      await mo(p, path);
      if (path === "/dashboard/members") await thay(nut(p, /Nguyễn Văn Tín,/));
    })) continue;
    await kiem(p, "Nhãn và tên nút " + path, async () => {
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      const fields = nodes.filter(n => !n.ignored &&
        ["button", "link", "DisclosureTriangle", "textbox", "searchbox", "combobox",
          "spinbutton", "radio", "checkbox", "switch"].includes(n.role.value));
      const bad = fields.filter(n => !n.name?.value?.trim());
      can(fields.length && !bad.length, bad.length + " thiếu tên " +
        bad.map(n => n.role.value + "#" + n.backendDOMNodeId).join(", "));
      return fields.length + " mục";
    });
    let r;
    await kiem(p, "Vùng bấm " + path, async () => {
      r = await p.evaluate(doTrang);
      can(!r.nho.length, r.nho.length + " dưới " + r.min + "px · " + r.nho.slice(0, 5).join(", "));
      return r.nut + " mục";
    });
    if (r) await kiem(p, "Tương phản " + path, async () => {
      tong += r.chu;
      can(!r.mo.length, r.mo.length + " thiếu tương phản · " + r.mo.slice(0, 5).join(", "));
      return r.chu + " đoạn đo được, không đo " + r.boQua;
    });
  }
  await kiem(p, "Độ phủ tương phản", () => {
    can(tong > 0, "Không đo được đoạn chữ nào");
    return tong + " đoạn";
  });
});
