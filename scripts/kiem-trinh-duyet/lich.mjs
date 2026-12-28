import { can, cayMau, chay, dangNhap, kiem, mo, nut, thay } from "./chung.mjs";

await chay(async trang => {
  const p = await trang();
  const click = name => nut(p, name).click();
  if (!await kiem(p, "Đăng nhập thành viên", () => dangNhap(p, "member"))) return;
  await kiem(p, "Lịch họ, chuyển tháng và quay lại", async () => {
    await mo(p, "/dashboard/events");
    const thang = p.locator("summary").filter({ hasText: /^Tháng / });
    const banDau = await thang.innerText();
    const [m, y] = banDau.match(/\d+/g).map(Number);
    await click("Tháng sau");
    await thay(thang.filter({ hasText: `Tháng ${m % 12 + 1}, ${m === 12 ? y + 1 : y}` }));
    await click("Tháng trước");
    await thay(thang.filter({ hasText: banDau }));
  });
  await kiem(p, "Ngày lễ 1/1 và tờ lịch hôm sau", async () => {
    await mo(p, "/dashboard/events");
    await p.locator("summary").filter({ hasText: /^Tháng / }).click();
    await click("Tháng 1");
    await thay(p.getByRole("button", { name: /Tết Dương lịch/, pressed: true }));
    await thay(p.locator("article strong").filter({ hasText: "Tết Dương lịch" }));
    await p.getByRole("link", { name: "Xem tờ lịch" }).click();
    const ngay = p.getByLabel("Ngày dương lịch, ngày/tháng/năm");
    const value = await ngay.inputValue();
    can(value.startsWith("01/01/"), "Tờ lịch mở sai ngày");
    await click("Hôm sau");
    can(await ngay.inputValue() === "02" + value.slice(2), "Chưa lật sang 2/1");
  });
  await kiem(p, "Trình chiếu cây, tạm dừng, chuyển lịch và thoát", async () => {
    await mo(p, "/dashboard/trinh-chieu?chieu");
    const tree = p.locator('[data-tree="true"]:not([data-old])');
    await thay(tree);
    await p.keyboard.press("Space");
    await thay(p.locator('[data-tree="true"][style*="paused"]'));
    await p.keyboard.press("Space");
    await p.keyboard.press("ArrowRight");
    await thay(p.locator('article[aria-label="Lịch hôm nay"]'));
    await tree.waitFor({ state: "hidden" });
    await p.keyboard.press("ArrowLeft");
    await thay(tree);
    await p.keyboard.press("Escape");
    await p.waitForURL(u => u.pathname === "/dashboard");
  });
  await kiem(p, "Mở album, xem ảnh kế và đóng", async () => {
    await mo(p, "/dashboard/gallery");
    await click(/Ngày cưới/);
    const hop = p.getByRole("dialog", { name: "Xem ảnh" });
    const anh = hop.locator("img");
    await thay(hop.locator("strong").filter({ hasText: "Ngày cưới" }));
    const src = await anh.getAttribute("src");
    await anh.evaluate(i => i.decode());
    await nut(hop, "Sau").click();
    await anh.evaluate(i => i.decode());
    can(src !== await anh.getAttribute("src"), "Ảnh không đổi");
    await p.keyboard.press("Escape");
    await hop.waitFor({ state: "hidden" });
  });
  await kiem(p, "Thống kê theo đời", async () => {
    await mo(p, "/dashboard/stats");
    await thay(p.getByRole("heading", { name: "Thống kê gia phả" }));
    await click("Các đời");
    await thay(p.getByRole("heading", { name: "Đời 1", exact: true }));
    await click("Tổng quan");
    await thay(p.getByRole("button", { name: "Tổng quan", pressed: true }));
  });
  await kiem(p, "Xưng hô bố con, sơ đồ và bảng", async () => {
    const { id } = await cayMau(p);
    const a = id("Nguyễn Gia Bảo"), b = id("Nguyễn Minh Đức");
    await mo(p, `/dashboard/kinship?p1=${a}&p2=${b}`);
    const kq = p.getByRole("status");
    await thay(kq.getByRole("heading", { name: /Bảo gọi Đức là Bố/i }));
    await thay(kq.getByText("Con", { exact: true }));
    for (const name of ["Sơ đồ quan hệ", "Bảng xưng hô"]) {
      await click(name);
      const hop = p.getByRole("dialog", { name });
      await thay(hop);
      await nut(hop, "Đóng").click();
      await hop.waitFor({ state: "hidden" });
    }
  });
});
