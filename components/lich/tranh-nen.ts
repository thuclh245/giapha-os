// Tranh nền tờ lịch. Thêm tranh: bỏ tệp .webp vào public/giao-dien/lich/ngay rồi ghi tên và các tháng hợp mùa.
const caNam = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const boTranh: Record<string, number[]> = {
  "pho-co": [9, 10, 11, 12, 1],
  "san-dinh": caNam,
  "doi-che": caNam,
  "thuyen-buom": caNam,
  "ban-gioc": caNam,
  "tam-coc": caNam,
  "cau-ngoi": caNam,
  "hoi-an": caNam,
  "bien-thuyen-thung": caNam,
  "rung-tram": caNam,
  "cho-noi": caNam,
  "ha-long": caNam,
  "ha-giang": caNam,
  "tay-nguyen": [12, 1, 2, 3, 4],
  "cay-gao": [2, 3, 4],
  "hoa-ban": [2, 3, 4],
  "dao-phai": [1, 2, 3],
  "mai-vang": [1, 2, 3],
  "dong-co": [3, 4, 7, 8],
  "ruong-nuoc": [5, 6],
  "song-huong": [5, 6, 7],
  "dam-sen": [5, 6, 7],
  "gieng-lang": [5, 6, 7, 8],
  "lua-chin": [8, 9, 10],
  "ho-guom": [8, 9, 10],
  "lang-thu": [9, 10, 11],
  "tam-giac-mach": [10, 11, 12],
  "lau-trang": [10, 11, 12],
  "cai-vang": [11, 12, 1],
  "song-may": [11, 12, 1, 2],
};
const tranhLe: Record<string, string> = {
  "Ông Công ông Táo": "ong-tao",
  "Giao thừa": "giao-thua",
  "Mùng Một Tết": "tet",
  "Mùng Hai Tết": "mung-hai",
  "Mùng Ba Tết": "mung-ba",
  "Rằm tháng Giêng": "ram-gieng",
  "Giỗ Tổ Hùng Vương": "hung-vuong",
  "Tết Trung thu": "trung-thu",
};

// Xáo tranh của một tháng. Cùng tháng và năm luôn ra cùng thứ tự.
function xao(nam: number, thang: number) {
  const bo = Object.keys(boTranh).filter((t) => boTranh[t].includes(thang));
  let hat = (nam * 12 + thang) * 2654435761;
  for (let i = bo.length - 1; i > 0; i--) {
    hat = Math.imul(hat ^ (hat >>> 15), 1597334677) + 1831565813;
    const j = ((hat ^ (hat >>> 13)) >>> 0) % (i + 1);
    [bo[i], bo[j]] = [bo[j], bo[i]];
  }
  return bo;
}

// Tranh trông như ngẫu nhiên nhưng cố định theo ngày, mở lại hay lên tivi vẫn là tranh đó.
export function tranhNgay(date: Date, le = "") {
  if (Object.hasOwn(tranhLe, le))
    return "/giao-dien/lich/le/" + tranhLe[le] + ".webp";
  const nam = date.getFullYear();
  const thang = date.getMonth();
  const bo = xao(nam, thang + 1);
  const cuoi = new Date(nam, thang, 0);
  const truoc = xao(cuoi.getFullYear(), cuoi.getMonth() + 1);
  // Mùng một dương không trùng tranh với ngày cuối tháng trước.
  if (bo[0] === truoc[(cuoi.getDate() - 1) % truoc.length])
    [bo[0], bo[1]] = [bo[1], bo[0]];
  return (
    "/giao-dien/lich/ngay/" + bo[(date.getDate() - 1) % bo.length] + ".webp"
  );
}
