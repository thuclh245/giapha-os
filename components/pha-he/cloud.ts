import type { Box } from "./chart";
// SVG chỉ chứa hình học và màu nội bộ. Tên người được React hiển thị riêng.
const gradients = `<linearGradient id="vien" x1="0" y1="0" x2="1" y2=".35"><stop offset="0%" stop-color="#94601a"/><stop offset="28%" stop-color="#ddb052"/><stop offset="52%" stop-color="#a87423"/><stop offset="74%" stop-color="#e6be66"/><stop offset="100%" stop-color="#94601a"/></linearGradient><linearGradient id="vienhong" x1="0" y1="0" x2="1" y2=".35"><stop offset="0%" stop-color="#a2553d"/><stop offset="28%" stop-color="#dc9a7e"/><stop offset="52%" stop-color="#b0674d"/><stop offset="74%" stop-color="#e2a88f"/><stop offset="100%" stop-color="#a2553d"/></linearGradient><linearGradient id="kim" x1="0" y1="0" x2="1" y2=".35"><stop offset="0%" stop-color="#ecca80"/><stop offset="32%" stop-color="#fcefc6"/><stop offset="55%" stop-color="#f0d596"/><stop offset="76%" stop-color="#fdf3d3"/><stop offset="100%" stop-color="#e9c678"/></linearGradient><linearGradient id="hong" x1="0" y1="0" x2="1" y2=".35"><stop offset="0%" stop-color="#eebfae"/><stop offset="32%" stop-color="#fce6dc"/><stop offset="55%" stop-color="#f2cdbf"/><stop offset="76%" stop-color="#fdeee7"/><stop offset="100%" stop-color="#ecb9a8"/></linearGradient>`;
// Mây cuộn: mép trên dưới lượn nhẹ, hai đầu là các múi mây; nét của múi đầu cuộn vào thành xoắn.
// Mọi chi tiết giữ tỉ lệ theo cỡ chữ, chỉ mép dài và số múi thay đổi theo ô.
export function cloud({ w, h, inset: a, rows, gold }: Box, id: string) {
  const b = w - a,
    k = Math.max(1, rows[0].font / 30);
  const n = (v: number) => Math.round(v * 100) / 100;
  const curl = rows[0].top + rows[0].height / 2;
  const lobes = Math.max(1, Math.round((h - curl) / (30 * k))),
    step = (h - curl) / lobes;
  const cusp = [
    curl,
    ...Array.from({ length: lobes - 1 }, (_, i) => curl + step * (i + 1)),
  ];
  const T = 2 * k,
    L = a + 20 * k,
    R = b - 20 * k,
    q = (R - L) / 4,
    c = (R + L) / 2;
  const edge = (y: number, s: number, from: number, to: number) => {
    const d = to > from ? 1 : -1;
    return (
      " C" +
      [
        from + d * q * 0.5,
        y,
        from + d * q * 0.5,
        y + s * 3.4 * k,
        from + d * q,
        y + s * 3.4 * k,
      ].map(n) +
      " C" +
      [from + d * q * 1.5, y + s * 3.4 * k, c - d * q * 0.55, y, c, y].map(n) +
      " C" +
      [
        c + d * q * 0.55,
        y,
        to - d * q * 1.5,
        y + s * 3.4 * k,
        to - d * q,
        y + s * 3.4 * k,
      ].map(n) +
      " C" +
      [to - d * q * 0.5, y + s * 3.4 * k, to - d * q * 0.5, y, to, y].map(n)
    );
  };
  // Một đầu mây, đi từ trên xuống; m lật sang trái, và chiều đi được đảo khi khép đường.
  const end = [[R, T]],
    seg = [];
  seg.push([b + 2 * k, T, b + 4 * k, cusp[0] - 4 * k, b - 7 * k, cusp[0]]);
  for (let i = 1; i < cusp.length; i++)
    seg.push([
      b + 3 * k,
      cusp[i - 1] + k,
      b + 3 * k,
      cusp[i] - k,
      b - 7 * k,
      cusp[i],
    ]);
  seg.push([b + 4 * k, cusp.at(-1)! + 4 * k, b + 2 * k, h - T, R, h - T]);
  let d = "M" + n(L) + " " + T + edge(T, 1, L, R);
  for (const p of seg) d += " C" + p.map(n);
  d += edge(h - T, -1, R, L);
  const flip = (x: number) => a + b - x;
  for (let i = seg.length - 1; i >= 0; i--) {
    const p = seg[i],
      to = i ? [seg[i - 1][4], seg[i - 1][5]] : end[0];
    d += " C" + [flip(p[2]), p[3], flip(p[0]), p[1], flip(to[0]), to[1]].map(n);
  }
  d += "Z";
  let bands = "",
    curls = "";
  rows.forEach((r, i) => {
    if (i)
      bands +=
        '<path d="M0 ' +
        r.top +
        " H" +
        w +
        " V" +
        h +
        ' H0Z" fill="' +
        r.bg +
        '"/><path d="M' +
        n(a + 14 * k) +
        " " +
        r.top +
        " H" +
        n(b - 14 * k) +
        '" stroke="' +
        gold +
        '" stroke-width="' +
        n(k) +
        '" stroke-opacity=".6"/>';
  });
  for (const left of [true, false]) {
    if (left && rows[0].icon) continue;
    curls +=
      '<path stroke-width="' +
      n(1.8) +
      '" transform="translate(' +
      n(left ? a + 7 * k : b - 7 * k) +
      " " +
      n(curl) +
      ") scale(" +
      n(left ? -k : k) +
      " " +
      n(k) +
      ')" d="M0 0C-5 5 -16 4 -16 -4C-16 -11 -5 -11 -5 -4C-5 0 -11 0 -11 -4"/>';
  }
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '"><defs>' +
    gradients +
    '<clipPath id="cut"><path d="' +
    d +
    '"/></clipPath></defs><path fill="' +
    rows[0].bg +
    '" d="' +
    d +
    '"/><g clip-path="url(#cut)">' +
    bands +
    '</g><g fill="none" stroke="' +
    gold +
    '" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="' +
    n(1.8 * k) +
    '" d="' +
    d +
    '"/>' +
    curls +
    "</g></svg>"
  )
    .replaceAll('id="', 'id="' + id + "-")
    .replaceAll("url(#", "url(#" + id + "-");
}
