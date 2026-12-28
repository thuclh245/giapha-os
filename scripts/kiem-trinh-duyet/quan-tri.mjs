import { randomUUID } from "node:crypto";
import { can, cayMau, chay, dangNhap, kiem, mo, nut, thay } from "./chung.mjs";

await chay(async trang => {
  const p = await trang();
  const ds = "/dashboard/members";
  const menu = p.locator('summary[aria-label="Tài khoản"]');
  const quanLy = p.getByRole("link", { name: /^Quản lý/ });
  const hoTen = p.getByLabel("Họ và tên *", { exact: true });
  const hoSo = name => p.getByRole("heading", { level: 1, name, exact: true });
  const ma = randomUUID().slice(0, 8);
  const cha = "Nguyễn Gia Bảo", con = "Nguyễn Văn Thử " + ma;
  const vo = "Trần Thị Thử " + ma, moi = "Trần Thị An " + ma;
  const tao = async (vai, than, ten) => {
    await mo(p, ds + "/new");
    await p.getByLabel("Người mới là").selectOption(vai);
    await nut(p, "Chọn người...").click();
    await p.getByLabel("Tìm theo tên hoặc năm sinh").fill(than);
    await p.getByRole("button").filter({ hasText: than }).click();
    await hoTen.fill(ten);
    await nut(p, "Lưu").click();
    await thay(hoSo(ten));
    const tree = await cayMau(p);
    const a = tree.id(than), b = tree.id(ten);
    can(b && new URL(p.url()).pathname === ds + "/" + b, "Chưa lưu đúng hồ sơ");
    can(tree.relationships.some(r => vai === "con"
      ? r.type === "biological_child" && r.person_a === a && r.person_b === b
      : r.type === "marriage" && [r.person_a, r.person_b].includes(a) &&
        [r.person_a, r.person_b].includes(b)), "Sai quan hệ sau khi lưu");
    return b;
  };
  await kiem(p, "Từ chối mật khẩu sai", () => dangNhap(p, "admin", true));
  if (!await kiem(p, "Đăng nhập quản trị và đối chiếu cây xem thử", async () => {
    const tree = await cayMau(p);
    await dangNhap(p, "admin");
    await menu.click();
    await thay(quanLy);
    await mo(p, ds + "/" + tree.id(cha));
    await thay(hoSo(cha));
    await thay(p.getByRole("link", { name: "Sửa hồ sơ" }));
  })) return;

  if (await kiem(p, "Thêm con", () => tao("con", cha, con)) &&
      await kiem(p, "Thêm vợ", () => tao("vo-chong", con, vo))) {
    await kiem(p, "Sửa tên và tải lại", async () => {
      const id = (await cayMau(p)).id(vo);
      await p.getByRole("link", { name: "Sửa hồ sơ" }).click();
      await thay(hoTen);
      can(await hoTen.inputValue() === vo, "Mở sai hồ sơ");
      await hoTen.fill(moi);
      await nut(p, "Lưu").click();
      await thay(hoSo(moi));
      await mo(p, ds + "/" + id);
      await thay(hoSo(moi));
    });
  }
  await kiem(p, "Kiểm tra gia phả, không áp dụng thay đổi", async () => {
    await mo(p, "/dashboard/lineage");
    await thay(hoSo("Kiểm tra gia phả"));
    await thay(p.getByText(/Cả \d+ hồ sơ đều khớp|Cập nhật \d+ hồ sơ/).first());
    can(!await p.locator("main").getByRole("alert").count(), "Lỗi tính đời");
  });

  // Dọn cả khi thao tác lưu đã ghi người nhưng chưa nối được quan hệ.
  for (const [loai, names] of [["vợ", [moi, vo]], ["con", [con]]]) {
    await kiem(p, "Xóa hồ sơ " + loai, async () => {
      const tree = await cayMau(p);
      const name = names.find(n => tree.id(n));
      can(name, "Không có hồ sơ thử để xóa");
      const id = tree.id(name);
      await mo(p, ds + "/" + id);
      await thay(hoSo(name));
      await nut(p, "Thông tin thêm").click();
      await nut(p, "Xóa hồ sơ").click();
      const dialog = p.getByRole("dialog", { name: "Xóa hồ sơ của " + name + "?" });
      await nut(dialog, "Xóa").click();
      await p.waitForURL(u => u.pathname === ds);
      const after = await cayMau(p);
      can(!after.persons.some(x => x.id === id) &&
        !after.relationships.some(r => r.person_a === id || r.person_b === id),
      "Còn hồ sơ hoặc quan hệ sau khi xóa");
    });
  }
  await kiem(p, "Đăng xuất, chặn truy cập lại", async () => {
    await mo(p, "/dashboard");
    await menu.click();
    await nut(p, "Đăng xuất").click();
    await p.waitForURL(u => u.pathname === "/login");
    await mo(p, "/dashboard/users", "/login");
    await thay(nut(p, "Đăng nhập"));
  });
  await kiem(p, "Thành viên không thấy quản lý, thêm, sửa, xóa", async () => {
    await dangNhap(p, "member");
    await menu.click();
    await thay(nut(p, "Đăng xuất"));
    can(!await quanLy.count(), "Có mục Quản lý");
    await mo(p, ds);
    await thay(nut(p, "Danh sách"));
    can(!await nut(p, "Thêm người").count(), "Có nút Thêm người");
    await mo(p, ds + "/" + (await cayMau(p)).id(cha));
    await thay(hoSo(cha));
    can(!await p.getByRole("link", { name: "Sửa hồ sơ" }).count() &&
      !await nut(p, "Sửa quan hệ").count(), "Có quyền sửa");
    await nut(p, "Thông tin thêm").click();
    await thay(p.getByRole("button", { name: "Thông tin thêm", pressed: true }));
    can(!await nut(p, "Xóa hồ sơ").count(), "Có nút Xóa hồ sơ");
  });
});
