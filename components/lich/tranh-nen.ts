// Mỗi tháng có một danh sách riêng. Thêm tên tệp (bỏ .webp) theo thứ tự ngày.
export const tranhThang = [
  ["pho-co", "san-dinh", "doi-che", "thuyen-buom"],
  ["cay-gao", "doi-che", "san-dinh"],
  ["cay-gao", "doi-che", "san-dinh"],
  ["cay-gao", "doi-che", "san-dinh"],
  ["dam-sen", "thuyen-buom", "doi-che"],
  ["dam-sen", "thuyen-buom", "doi-che"],
  ["dam-sen", "thuyen-buom", "doi-che"],
  ["lua-chin", "ho-guom", "san-dinh", "thuyen-buom"],
  ["lua-chin", "ho-guom", "san-dinh", "thuyen-buom"],
  ["lua-chin", "ho-guom", "san-dinh", "thuyen-buom"],
  ["pho-co", "san-dinh", "doi-che", "thuyen-buom"],
  ["pho-co", "san-dinh", "doi-che", "thuyen-buom"],
];
export function tranhNgay(ngay: number, thang: number) {
  const bo = tranhThang[thang - 1];
  return "/giao-dien/lich/ngay/" + bo[(ngay - 1) % bo.length] + ".webp";
}
