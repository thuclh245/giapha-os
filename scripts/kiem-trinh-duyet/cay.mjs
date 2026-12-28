import { can, chay, kiem, mo, nut, thay } from "./chung.mjs";

await chay(async trang => {
  const p = await trang();
  const ten = "Nguyễn Văn Cẩn";
  const vung = p.getByRole("region", { name: /^Sơ đồ gia phả/ });
  const nguoi = nut(vung, /^Nguyễn Văn Cẩn,/);
  const thu = p.getByRole("dialog", { name: ten, exact: true });
  const an = () => thu.waitFor({ state: "hidden" });
  const click = name => nut(p, name).click();
  let id;
  if (!await kiem(p, "Mở cây", async () => {
    await mo(p, "/dashboard/members?view=hall");
    await thay(nguoi);
    id = await nguoi.getAttribute("data-person");
    can(id, "Thiếu mã người");
  })) return;

  await kiem(p, "Phóng to", async () => {
    const before = await nguoi.boundingBox();
    await click("Phóng to");
    can((await nguoi.boundingBox()).width > before.width, "Ô tên không lớn lên");
  });
  await kiem(p, "Kéo cây bằng chuột", async () => {
    const before = await nguoi.boundingBox();
    const b = await vung.boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 94, y + 32, { steps: 8 });
    await p.mouse.up();
    can((await nguoi.boundingBox()).x > before.x + 40, "Cây không đi theo chuột");
    can(!await thu.isVisible(), "Kéo lại mở hồ sơ");
  });
  await kiem(p, "Lọc đời và con trai", async () => {
    await click("Toàn cảnh");
    await click(/^Lọc, đang xem/);
    await click("Đời 2");
    await click("Con trai");
    await thay(p.getByRole("button", { name: "Con trai", pressed: true }));
    await p.keyboard.press("Escape");
    await thay(nguoi);
    await nut(vung, /^Lê Thị Hòa,/).waitFor({ state: "hidden" });
    can(!await nut(vung, /Đời [3-9]/).count(), "Còn đời sau đời 2");
  });
  await kiem(p, "Chạm tên, mở và đóng cuốn thư", async () => {
    await click("Toàn cảnh");
    await nguoi.tap();
    await thay(thu);
    can(new URL(p.url()).searchParams.get("memberModalId") === id, "Mở nhầm người");
    await nut(thu, "Đóng").click();
    await an();
  });
  await kiem(p, "Hiện ảnh trên cây", async () => {
    await click("Hiện ảnh");
    await thay(nut(p, "Thu gọn"));
    await thay(nguoi.locator("img"));
    can(await nguoi.evaluate(el => el.offsetWidth === 168 && el.offsetHeight === 204),
      "Sai khổ thẻ ảnh");
  });
  await kiem(p, "Danh sách và cây cùng mã người", async () => {
    await click("Danh sách");
    await thay(nut(p, /^Lọc, đang xem .*Đời 2.*Con trai/));
    await click(/Nguyễn Văn Cẩn/);
    await thay(thu);
    can(new URL(p.url()).searchParams.get("memberModalId") === id, "Danh sách mở nhầm người");
    await nut(thu, "Xem trên cây").click();
    await an();
    await thay(vung.locator(`[data-person="${id}"][data-selected="true"]`));
    await click("Thu gọn");
    await thay(nut(p, "Hiện ảnh"));
  });
});
