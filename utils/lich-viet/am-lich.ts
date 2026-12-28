// Âm lịch Việt Nam theo giờ UTC+7, thuật toán của Hồ Ngọc Đức (từ Jean Meeus, "Astronomical Algorithms").
const ZONE = 7,
  RAD = Math.PI / 180,
  SYNODIC = 29.530588853;
const dayNumber = (y: number, m: number, d: number) =>
  Math.round(Date.UTC(y, m - 1, d) / 864e5) + 2440588;

// Hai kỳ sóc sát nửa đêm UTC+7 mà chuỗi rút gọn làm tròn sang hôm sau
// trong 1900–2100. Giờ sóc Julian UT tính từ msaLonT và dtT của
// lunar-javascript, kiểm lại từng kỳ trong scripts/kiem-xung-ho.mjs.
const preciseMoons = new Map([
  [550, 2431262.208013672],
  [2139, 2478186.207687629],
]);

function newMoon(k: number) {
  const precise = preciseMoons.get(k);
  if (precise != null) return Math.floor(precise + 0.5 + ZONE / 24);
  const T = k / 1236.85,
    T2 = T * T,
    T3 = T2 * T;
  const M = (359.2242 + 29.10535608 * k - 3.33e-5 * T2 - 3.47e-6 * T3) * RAD;
  const N =
    (306.0253 + 385.81691806 * k + 0.0107306 * T2 + 1.236e-5 * T3) * RAD;
  const F = (21.2964 + 390.67050646 * k - 0.0016528 * T2 - 2.39e-6 * T3) * RAD;
  const mean =
    2415020.75933 +
    29.53058868 * k +
    1.178e-4 * T2 -
    1.55e-7 * T3 +
    3.3e-4 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * RAD);
  const C =
    (0.1734 - 3.93e-4 * T) * Math.sin(M) +
    0.0021 * Math.sin(2 * M) -
    0.4068 * Math.sin(N) +
    0.0161 * Math.sin(2 * N) -
    4e-4 * Math.sin(3 * N) +
    0.0104 * Math.sin(2 * F) -
    0.0051 * Math.sin(M + N) -
    0.0074 * Math.sin(M - N) +
    4e-4 * Math.sin(2 * F + M) -
    4e-4 * Math.sin(2 * F - M) -
    6e-4 * Math.sin(2 * F + N) +
    0.001 * Math.sin(2 * F - N) +
    5e-4 * Math.sin(2 * N + M);
  const delta =
    T < -11
      ? 0.001 + 8.39e-4 * T + 2.261e-4 * T2 - 8.45e-6 * T3 - 8.1e-8 * T * T3
      : -2.78e-4 + 2.65e-4 * T + 2.62e-4 * T2;
  return Math.floor(mean + C - delta + 0.5 + ZONE / 24);
}
function sunSector(day: number) {
  const T = (day - 0.5 - ZONE / 24 - 2451545) / 36525,
    T2 = T * T;
  const M = (357.5291 + 35999.0503 * T - 1.559e-4 * T2 - 4.8e-7 * T * T2) * RAD;
  const L =
    (280.46645 +
      36000.76983 * T +
      3.032e-4 * T2 +
      (1.9146 - 0.004817 * T - 1.4e-5 * T2) * Math.sin(M) +
      (0.019993 - 1.01e-4 * T) * Math.sin(2 * M) +
      2.9e-4 * Math.sin(3 * M)) *
    RAD;
  return Math.floor(
    ((L - 2 * Math.PI * Math.floor(L / (2 * Math.PI))) / Math.PI) * 6,
  );
}
function month11(year: number) {
  const k = Math.floor((dayNumber(year, 12, 31) - 2415021) / 29.530588853),
    moon = newMoon(k);
  return sunSector(moon) >= 9 ? newMoon(k - 1) : moon;
}
function leapOffset(start: number) {
  const k = Math.floor((start - 2415021.076998695) / SYNODIC + 0.5);
  let i = 1,
    last,
    arc = sunSector(newMoon(k + 1));
  do {
    last = arc;
    i += 1;
    arc = sunSector(newMoon(k + i));
  } while (arc !== last && i < 14);
  return i - 1;
}

const can = [
  "Canh",
  "Tân",
  "Nhâm",
  "Quý",
  "Giáp",
  "Ất",
  "Bính",
  "Đinh",
  "Mậu",
  "Kỷ",
];
const chi = [
  "Thân",
  "Dậu",
  "Tuất",
  "Hợi",
  "Tý",
  "Sửu",
  "Dần",
  "Mão",
  "Thìn",
  "Tỵ",
  "Ngọ",
  "Mùi",
];

export function lunarOf(date: Date) {
  const solarYear = date.getFullYear(),
    day = dayNumber(solarYear, date.getMonth() + 1, date.getDate());
  // Chu kỳ trung bình chỉ cho ước lượng. Lấy ngày sóc gần nhất không
  // sau ngày đang xét, kể cả khi chính kỳ k vẫn còn ở phía trước.
  let k = Math.floor((day - 2415021.076998695) / SYNODIC);
  while (newMoon(k) > day) k--;
  while (newMoon(k + 1) <= day) k++;
  const start = newMoon(k);
  let from = month11(solarYear),
    to = from,
    year = solarYear;
  if (from >= start) from = month11(solarYear - 1);
  else {
    year += 1;
    to = month11(solarYear + 1);
  }
  const diff = Math.floor((start - from) / 29);
  let month = diff + 11,
    leap = false;
  if (to - from > 365) {
    const offset = leapOffset(from);
    if (diff >= offset) {
      month = diff + 10;
      leap = diff === offset;
    }
  }
  if (month > 12) month -= 12;
  if (month >= 11 && diff < 4) year -= 1;
  return {
    day: day - start + 1,
    month,
    leap,
    year: `${can[year % 10]} ${chi[year % 12]}`,
  };
}
