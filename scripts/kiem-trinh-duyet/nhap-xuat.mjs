// Chỉ phục hồi trên máy chủ xem thử với bộ họ Nguyễn bịa.
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { can, cayMau, chay, dangNhap, kiem, mo, nut, thay } from "./chung.mjs";

async function tai(p, thaoTac) {
  const [file] = await Promise.all([p.waitForEvent("download"), thaoTac()]);
  const buffer = await readFile(await file.path());
  return {
    tep: { name: file.suggestedFilename(), mimeType: "application/json", buffer },
    data: JSON.parse(buffer.toString("utf8")),
  };
}

// Phục hồi tạo lại mã quan hệ và thời điểm ghi. So nội dung từng dòng.
function doiChieu(truoc, sau, phucHoi = false) {
  for (const bang of ["persons", "relationships", "person_details_private", "custom_events"]) {
    const dong = data => data[bang].map(row => {
      const r = { ...row };
      if (phucHoi) {
        delete r.created_at;
        delete r.updated_at;
        if (bang === "relationships") delete r.id;
      }
      return JSON.stringify(r, Object.keys(r).sort());
    }).sort();
    can(isDeepStrictEqual(dong(truoc), dong(sau)), "Dữ liệu thay đổi ở " + bang);
  }
  return sau.persons.length + " người, " + sau.relationships.length + " quan hệ";
}

await chay(async trang => {
  const p = await trang();
  const xuat = () => tai(p, () => nut(p, "Tải bản sao lưu (JSON)").click());
  const chon = file => p.getByLabel("Tệp phục hồi").setInputFiles(file);
  let goc, sau;
  if (!await kiem(p, "Xuất JSON toàn bộ gia phả thử", async () => {
    can(process.env.XEM_THU !== "ho", "Chỉ dùng họ Nguyễn bịa");
    const tree = await cayMau(p);
    await dangNhap(p, "admin");
    await mo(p, "/dashboard/data");
    goc = await xuat();
    const { persons, relationships, person_details_private, custom_events } = goc.data;
    const ten = new Map(tree.persons.map(x => [x.id, x.full_name]));
    can(persons.length === ten.size && persons.every(x => ten.get(x.id) === x.full_name) &&
      relationships.length && relationships.length === tree.relationships.length &&
      person_details_private.length && custom_events.length, "Bản sao không khớp máy chủ thử");
    return persons.length + " người, " + relationships.length + " quan hệ";
  })) return;

  if (!await kiem(p, "Phục hồi chính tệp vừa xuất", async () => {
    const tuDong = await tai(p, () => chon(goc.tep));
    doiChieu(goc.data, tuDong.data);
    const hop = p.getByRole("dialog", { name: "Kiểm tra bản sao lưu" });
    await hop.getByLabel(/Gõ PHỤC HỒI/).fill("PHỤC HỒI");
    await nut(hop, "Tiếp tục").click();
    const hoi = p.getByRole("dialog", { name: "Xóa dữ liệu cũ và phục hồi?" });
    await nut(hoi, "Phục hồi").click();
    await thay(p.getByRole("status").filter({
      hasText: `Đã phục hồi ${goc.data.persons.length} hồ sơ, ${goc.data.relationships.length} quan hệ`,
    }));
    sau = (await xuat()).data;
    return doiChieu(goc.data, sau, true);
  })) return;

  await kiem(p, "Từ chối JSON bị cắt, giữ nguyên dữ liệu", async () => {
    await chon({ ...goc.tep, name: "hong.json", buffer: goc.tep.buffer.subarray(0, -1) });
    await thay(p.getByRole("status").filter({ hasText: "Tệp JSON không hợp lệ." }));
    can(!await p.getByRole("dialog").count(), "Vẫn cho phép phục hồi");
    return doiChieu(sau, (await xuat()).data);
  });
});
