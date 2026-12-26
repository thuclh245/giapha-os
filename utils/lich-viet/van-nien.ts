// Lịch vạn niên cho một ngày bất kỳ. Tất cả tính tại chỗ bằng công thức: không gọi API, không cần mạng, không lưu sẵn cuốn lịch.
import {
  type Viec,
  lunarOf,
  viecTrongNgay,
  tenNgayAm,
  tenThangAm,
} from "./viec-ho";
const CAN = [
  "Giáp",
  "Ất",
  "Bính",
  "Đinh",
  "Mậu",
  "Kỷ",
  "Canh",
  "Tân",
  "Nhâm",
  "Quý",
];
const CHI = [
  "Tý",
  "Sửu",
  "Dần",
  "Mão",
  "Thìn",
  "Tỵ",
  "Ngọ",
  "Mùi",
  "Thân",
  "Dậu",
  "Tuất",
  "Hợi",
];
const TIET = [
  "Xuân phân",
  "Thanh minh",
  "Cốc vũ",
  "Lập hạ",
  "Tiểu mãn",
  "Mang chủng",
  "Hạ chí",
  "Tiểu thử",
  "Đại thử",
  "Lập thu",
  "Xử thử",
  "Bạch lộ",
  "Thu phân",
  "Hàn lộ",
  "Sương giáng",
  "Lập đông",
  "Tiểu tuyết",
  "Đại tuyết",
  "Đông chí",
  "Tiểu hàn",
  "Đại hàn",
  "Lập xuân",
  "Vũ thủy",
  "Kinh trập",
];
const TRUC = [
  "Kiến",
  "Trừ",
  "Mãn",
  "Bình",
  "Định",
  "Chấp",
  "Phá",
  "Nguy",
  "Thành",
  "Thu",
  "Khai",
  "Bế",
];
const SAO = [
  "Giác",
  "Cang",
  "Đê",
  "Phòng",
  "Tâm",
  "Vĩ",
  "Cơ",
  "Đẩu",
  "Ngưu",
  "Nữ",
  "Hư",
  "Nguy",
  "Thất",
  "Bích",
  "Khuê",
  "Lâu",
  "Vị",
  "Mão",
  "Tất",
  "Chủy",
  "Sâm",
  "Tỉnh",
  "Quỷ",
  "Liễu",
  "Tinh",
  "Trương",
  "Dực",
  "Chẩn",
];
const NAP_AM = [
  "Hải Trung Kim",
  "Lư Trung Hỏa",
  "Đại Lâm Mộc",
  "Lộ Bàng Thổ",
  "Kiếm Phong Kim",
  "Sơn Đầu Hỏa",
  "Giản Hạ Thủy",
  "Thành Đầu Thổ",
  "Bạch Lạp Kim",
  "Dương Liễu Mộc",
  "Tuyền Trung Thủy",
  "Ốc Thượng Thổ",
  "Tích Lịch Hỏa",
  "Tùng Bách Mộc",
  "Trường Lưu Thủy",
  "Sa Trung Kim",
  "Sơn Hạ Hỏa",
  "Bình Địa Mộc",
  "Bích Thượng Thổ",
  "Kim Bạch Kim",
  "Phúc Đăng Hỏa",
  "Thiên Hà Thủy",
  "Đại Trạch Thổ",
  "Thoa Xuyến Kim",
  "Tang Đố Mộc",
  "Đại Khê Thủy",
  "Sa Trung Thổ",
  "Thiên Thượng Hỏa",
  "Thạch Lựu Mộc",
  "Đại Hải Thủy",
];
const THAN = [
    "Thanh Long",
    "Minh Đường",
    "Thiên Hình",
    "Chu Tước",
    "Kim Quỹ",
    "Kim Đường",
    "Bạch Hổ",
    "Ngọc Đường",
    "Thiên Lao",
    "Nguyên Vũ",
    "Tư Mệnh",
    "Câu Trần",
  ],
  TOT = [0, 1, 4, 5, 7, 10];
const HY_THAN = ["Đông Bắc", "Tây Bắc", "Tây Nam", "Nam", "Đông Nam"];
const TAI_THAN = [
  "Đông Nam",
  "Đông Nam",
  "Đông",
  "Đông",
  "Bắc",
  "Nam",
  "Tây Nam",
  "Tây Nam",
  "Tây",
  "Tây Bắc",
];

const mod = (a: number, n: number) => ((a % n) + n) % n;
export const soNgay = (d: Date) =>
  Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) +
  2440588;
// Kinh độ Mặt Trời (độ) lúc 0 giờ Việt Nam đầu ngày jd (Meeus, độ chính xác khoảng 0,01°).
function kinhDo(jd: number) {
  const T = (jd - 0.5 - 7 / 24 - 2451545) / 36525,
    R = Math.PI / 180;
  const M = (357.52911 + 35999.05029 * T - 1.537e-4 * T * T) * R;
  const L =
    280.46646 +
    36000.76983 * T +
    3.032e-4 * T * T +
    (1.914602 - 0.004817 * T - 1.4e-5 * T * T) * Math.sin(M) +
    (0.019993 - 1.01e-4 * T) * Math.sin(2 * M) +
    2.89e-4 * Math.sin(3 * M);
  return mod(
    L - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * T) * R),
    360,
  );
}

export function vanNien(date: Date, viec: Viec[] = viecTrongNgay(date)) {
  const jd = soNgay(date),
    am = lunarOf(date),
    can = mod(jd + 9, 10),
    chi = mod(jd + 1, 12);
  // Ngày chuyển tiết tính là ngày của tiết mới, nên lấy vị trí cuối ngày.
  const cuoi = kinhDo(jd + 1),
    tiet = Math.floor(cuoi / 15),
    doiTiet = Math.floor(kinhDo(jd) / 15) !== tiet;
  const chiTiet = mod(Math.floor(mod(cuoi - 315, 360) / 30) + 2, 12);
  const canNam = CAN.indexOf(am.year.split(" ")[0]);
  const than = mod(chi - mod((am.month - 1) * 2, 12), 12);
  const gio = CHI.map((ten, i) => ({
    ten,
    tu: mod(i * 2 - 1, 24),
    den: mod(i * 2 + 1, 24),
    tot: TOT.includes(mod(i - mod((chi - 2) * 2, 12), 12)),
  }));
  const cap = Array.from({ length: 60 }, (_, i) => i).find(
    (i) => i % 10 === can && i % 12 === chi,
  )!;
  const demThang = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  let conLai = 0;
  while (
    conLai < 30 &&
    lunarOf(
      new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate() + conLai + 1,
      ),
    ).day !== 1
  )
    conLai++;
  const dauNam = new Date(date.getFullYear(), 0, 1),
    thuTuNgay = jd - soNgay(dauNam) + 1;
  return {
    ngay: date.getDate(),
    thang: date.getMonth() + 1,
    nam: date.getFullYear(),
    thu: [
      "Chủ nhật",
      "Thứ Hai",
      "Thứ Ba",
      "Thứ Tư",
      "Thứ Năm",
      "Thứ Sáu",
      "Thứ Bảy",
    ][date.getDay()],
    thuSo: date.getDay(),
    thuTuNgay,
    soNgayThang: demThang(date),
    am: {
      ngay: am.day,
      thang: am.month,
      nhuan: am.leap,
      tenNgay: tenNgayAm(am.day),
      tenThang: tenThangAm(am.month) + (am.leap ? " nhuận" : ""),
      thangDu: am.day + conLai === 30,
    }, // thangDu: tháng đủ 30 ngày, ngược lại tháng thiếu 29
    canChi: {
      ngay: `${CAN[can]} ${CHI[chi]}`,
      thang: `${CAN[mod(canNam * 2 + am.month + 1, 10)]} ${CHI[mod(am.month + 1, 12)]}`,
      nam: am.year,
      gioDau: `${CAN[(can % 5) * 2]} Tý`,
    },
    napAm: NAP_AM[cap >> 1],
    hanh: NAP_AM[cap >> 1].split(" ").at(-1),
    tiet: { ten: TIET[tiet], batDau: doiTiet },
    truc: TRUC[mod(chi - chiTiet, 12)],
    sao: SAO[mod(jd + 11, 28)],
    hoangDao: { tot: TOT.includes(than), than: THAN[than] },
    gio,
    gioTot: gio.filter((g) => g.tot),
    xungTuoi: CHI[(chi + 6) % 12],
    huong: { hyThan: HY_THAN[can % 5], taiThan: TAI_THAN[can] },
    viec, // lễ tết, giỗ, sinh nhật, việc họ đúng ngày này
    cau: CAU[mod(jd, CAU.length)],
  };
}

// Tục ngữ, ca dao dân gian, mỗi ngày một câu.
export const CAU = `Cây có cội, nước có nguồn.
Uống nước nhớ nguồn.
Ăn quả nhớ kẻ trồng cây.
Công cha như núi Thái Sơn,|Nghĩa mẹ như nước trong nguồn chảy ra.
Một giọt máu đào hơn ao nước lã.
Chị ngã em nâng.
Anh em như thể tay chân,|Rách lành đùm bọc, dở hay đỡ đần.
Con người có tổ có tông,|Như cây có cội, như sông có nguồn.
Đói cho sạch, rách cho thơm.
Có công mài sắt, có ngày nên kim.
Tốt gỗ hơn tốt nước sơn.
Lá lành đùm lá rách.
Bầu ơi thương lấy bí cùng,|Tuy rằng khác giống nhưng chung một giàn.
Một cây làm chẳng nên non,|Ba cây chụm lại nên hòn núi cao.
Đi một ngày đàng, học một sàng khôn.
Kính lão đắc thọ.
Lời nói chẳng mất tiền mua,|Lựa lời mà nói cho vừa lòng nhau.
Gần mực thì đen, gần đèn thì sáng.
Không thầy đố mày làm nên.
Muốn sang thì bắc cầu kiều,|Muốn con hay chữ thì yêu lấy thầy.
Nhiễu điều phủ lấy giá gương,|Người trong một nước phải thương nhau cùng.
Thương người như thể thương thân.
Chim có tổ, người có tông.
Trẻ cậy cha, già cậy con.
Con hơn cha là nhà có phúc.
Thuận vợ thuận chồng, tát bể Đông cũng cạn.
Giấy rách phải giữ lấy lề.
Chớp đông nhay nháy, gà gáy thì mưa.
Đêm tháng năm chưa nằm đã sáng,|Ngày tháng mười chưa cười đã tối.
Nhất nước, nhì phân, tam cần, tứ giống.
Ai ơi bưng bát cơm đầy,|Dẻo thơm một hạt, đắng cay muôn phần.
Khôn ngoan đối đáp người ngoài,|Gà cùng một mẹ chớ hoài đá nhau.
Máu chảy ruột mềm.
Môi hở răng lạnh.
Ăn trông nồi, ngồi trông hướng.
Học ăn, học nói, học gói, học mở.
Kiến tha lâu cũng đầy tổ.`
  .split("\n")
  .map((c) => c.split("|"));
