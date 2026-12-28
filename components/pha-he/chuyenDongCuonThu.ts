import css from "./cuon-thu.module.css";
export const base = "/giao-dien/pha-he/cuon-thu/";
export const doc = () => innerWidth <= 680 && innerHeight >= innerWidth;
// Dùng chung lượt giải mã giữa lúc rảnh và lần bấm mở hồ sơ.
const decoded = new Map<string, Promise<void>>();
export function prepare() {
  const names = [
    "nep",
    "cuon-bong",
    "tua-1",
    "tua-2",
    "tua-3",
    "ngan-2",
    "vach-doc",
    "dong-ke",
    "nut-2",
    "nut-2-sang",
  ];
  for (const m of ["", "-mat"]) {
    names.push("lua" + m, "truc" + m, "dau-ten" + m);
    if (doc()) names.push("lua-dung" + m);
  }
  return Promise.all(
    names.map((name) => {
      const cached = decoded.get(name);
      if (cached) return cached;
      const img = new Image();
      img.src = base + name + ".webp";
      const ready = img.decode().catch(() => {
        decoded.delete(name);
      });
      decoded.set(name, ready);
      return ready;
    }),
  );
}
export function scrollMotion(thu: HTMLElement) {
  const it = matchMedia("(prefers-reduced-motion: reduce)");
  /* ---- Cuốn thư: p = 0 cuộn kín, 1 mở hết. Chỉ transform và opacity nên card đồ họa tự chạy. ---- */
  let S = 0,
    N = 0,
    T = 0,
    p = 0,
    nhom: Animation[] = [];
  const TAM = 0.495;
  const E = (s: string, g = thu) => g.querySelector<HTMLElement>(s)!;
  function do_() {
    const W = innerWidth,
      H = Math.max(240, innerHeight),
      d = doc();
    // Trục dài 1,2 lần chiều cao lụa. Chừa chỗ hai bên cho tua.
    const limit = Math.min((H - 32) / 1.2, W * 0.62);
    S = d
      ? Math.min(W * 0.82, Math.max(268, H * 0.46))
      : Math.min(H * 0.7, W * 0.44, limit);
    N = d
      ? Math.min(S * 1.05, H / 2 - S * 0.34)
      : Math.min(W * 0.41, Math.max(limit * 0.9372, 300));

    for (const [k, v] of [
      ["--S", S + "px"],
      ["--N", N + "px"],
      ["--tam", String(TAM)],
    ])
      thu.style.setProperty(k, v);
    fit();
    if (!d && thu.querySelector("h1")) {
      const overflow = [E("." + css.tin), E("." + css.nha)].map(
        (el) => el.scrollHeight - el.clientHeight,
      );
      // Nội dung chiếm 78% lụa sau khi trừ hai dải gấm.
      const extra = Math.max(...overflow);
      if (extra > 0) {
        S = Math.min(limit, S + Math.ceil((extra + 2) / 0.78));
        thu.style.setProperty("--S", S + "px");
      }
    }
    T = S * 0.074;
    fade();
  }
  const xOf = (p: number) => T + p * (N - T);
  function cac() {
    const d = doc(),
      t = (v: number) =>
        d ? `translate3d(0,${v}px,0)` : `translate3d(${v}px,0,0)`,
      o = (p: number) => N - xOf(p);
    const kx = S * 0.1625 * (TAM - 0.09),
      ky = 0.4262 * 1.2 * S;
    const L: [HTMLElement, (p: number) => Keyframe][] = [
      [E("." + css.k1), (p) => ({ transform: t(o(p)) })],
      [E("[data-k2]"), (p) => ({ transform: t(-2 * o(p)) })],
      [E("[data-k3]"), (p) => ({ transform: t(o(p)) })],
      [
        E("." + css.bong),
        (p) => ({
          transform: d ? `scaleY(${xOf(p) / N})` : `scaleX(${xOf(p) / N})`,
        }),
      ],
    ];
    for (const [c, h] of [
      ["a", -1],
      ["b", 1],
    ] as const) {
      const g = E("." + css.ong + "." + css[c]);
      L.push(
        [g, (p) => ({ transform: t(h * xOf(p)) })],
        [
          E("." + css.cuon, g),
          (p) => ({
            transform: `scaleX(${1 - 0.52 * p})`,
            opacity: Math.min(1, (1 - p) * 8),
          }),
        ],
        [
          E("i", g),
          (p) => ({ transform: `translate3d(${-xOf(p) * 0.9}px,0,0)` }),
        ],
        [E("." + css.nep, g), (p) => ({ opacity: 1 - 0.35 * p })],
      );
      tua[c].goc = d ? [h < 0 ? ky : -ky, kx] : [h * kx, -ky];
    }
    return L;
  }
  function dat(v: number) {
    nhom.forEach((a) => a.cancel());
    nhom = [];
    p = v;
    for (const [e, f] of cac()) Object.assign(e.style, f(v));
  }
  const luc = () =>
    nhom.length && nhom[0].playState === "running"
      ? bd + (kt - bd) * (nhom[0].effect!.getComputedTiming().progress ?? 1)
      : p;
  let bd = 0,
    kt = 0;
  function lan(den: number, ms: number, easing: string) {
    bd = luc();
    kt = den;
    const c = [
        bd,
        ...((bd < 0.875 && den > 0.875) || (bd > 0.875 && den < 0.875)
          ? [0.875]
          : []),
        den,
      ],
      off = (v: number) => (den === bd ? 1 : (v - bd) / (den - bd));
    const ds = cac().map(
      ([e, f]) => [e, c.map((v) => ({ ...f(v), offset: off(v) }))] as const,
    );
    nhom.forEach((a) => a.cancel());
    for (const [e, k] of ds) {
      const last: Keyframe = k.at(-1)!;
      if (last.transform) e.style.transform = String(last.transform);
      if (last.opacity != null) e.style.opacity = String(last.opacity);
    }
    p = den;
    if (it.matches || bd === den) {
      nhom = [];
      return Promise.resolve();
    }
    nhom = ds.map(([e, k]) =>
      e.animate([...k], {
        duration: ms * Math.max(0.35, Math.abs(den - bd)),
        easing,
      }),
    );
    const now = document.timeline.currentTime;
    nhom.forEach((a) => (a.startTime = now));
    return nhom[0].finished.catch(() => {});
  }

  /* ---- Tua: con lắc hai nhịp. Dây và chóp đưa trước, hai lớp sợi theo sau; quán tính lấy từ trục đang lăn, xem lâu thì có gió khẽ. ---- */
  function tassel(c: "a" | "b", h: number, f: number) {
    const e = E("." + css.tua + "." + css[c]);
    return {
      e,
      h,
      f,
      s: e.querySelectorAll<HTMLElement>("." + css.soi),
      w: [0, 0, 0],
      v: [0, 0, 0],
      goc: [0, 0],
    };
  }
  const tua = { a: tassel("a", -1, 0), b: tassel("b", 1, 2.1) };
  let khung = 0,
    cu = 0,
    xc = 0,
    vc = 0;
  function gio(t: number, f: number) {
    const c = (t + f * 0.7) % 11,
      g = c < 2.6 ? Math.sin((c / 2.6) * Math.PI) ** 2 : 0;
    return (
      0.9 * Math.sin(t * 1.15 + f) +
      0.45 * Math.sin(t * 2.3 + f * 1.7) +
      g * 2.6 * Math.sin(t * 2.1 + f)
    );
  }
  function nhip(n: number) {
    if (!it.matches) khung = requestAnimationFrame(nhip);
    const dt = Math.min(0.034, (n - cu) / 1000 || 0.016);
    cu = n;
    const x = xOf(luc()),
      v = (x - xc) / dt,
      g = Math.max(-9000, Math.min(9000, (v - vc) / dt));
    xc = x;
    vc = v;
    const d = doc();
    for (const k of ["a", "b"] as const) {
      const u = tua[k],
        w = u.w,
        V = u.v,
        day = d ? 0 : ((-u.h * g) / S) * 34,
        W = it.matches ? 0 : gio(n / 1000, u.f) * 24;
      for (let i = 0; i < 4; i++) {
        const h = dt / 4;
        V[0] +=
          (-34 * w[0] -
            2.1 * V[0] -
            day * -1 +
            W +
            (d ? (v / S) * u.h * 46 : 0)) *
          h;
        w[0] += V[0] * h;
        V[1] += (-58 * (w[1] - w[0] * 1.15) - 3.4 * V[1] + W * 0.9) * h;
        w[1] += V[1] * h;
        V[2] += (-46 * (w[2] - w[0] * 1.25) - 2.8 * V[2] + W * 1.2) * h;
        w[2] += V[2] * h;
      }
      for (let i = 0; i < 3; i++) {
        w[i] = Math.max(-32, Math.min(32, w[i]));
      }
      const c = d
        ? [u.goc[0], u.goc[1] + u.h * x]
        : [u.goc[0] + u.h * x, u.goc[1]];
      u.e.style.transform = `translate3d(${c[0]}px,${c[1]}px,0) rotate(${w[0].toFixed(2)}deg)`;
      u.s[0].style.transform = `rotate(${(w[1] - w[0]).toFixed(2)}deg)`;
      u.s[1].style.transform = `rotate(${(w[2] - w[0]).toFixed(2)}deg)`;
    }
  }
  function batTua(b: boolean) {
    cancelAnimationFrame(khung);
    if (b) {
      cu = performance.now();
      xc = xOf(luc());
      vc = 0;
      if (it.matches) {
        for (const u of Object.values(tua)) {
          u.w.fill(0);
          u.v.fill(0);
        }
        nhip(cu);
      } else if (!document.hidden) khung = requestAnimationFrame(nhip);
    }
  }

  function fit() {
    const h = thu.querySelector<HTMLElement>("h1 span");
    if (!h) return;
    h.style.fontSize = "";
    h.style.whiteSpace = "nowrap";
    const width = h.clientWidth;
    if (width && h.scrollWidth > width) {
      const size = parseFloat(getComputedStyle(h).fontSize);
      h.style.fontSize = Math.max(16, (size * (width - 2)) / h.scrollWidth) + "px";
    }
    h.style.whiteSpace = "";
  }
  function fade() {
    for (const el of thu.querySelectorAll<HTMLElement>(
      "." + css.giua + ", ." + css.tin + ", ." + css.nha,
    )) {
      el.classList.toggle(
        css.conTiep,
        el.clientHeight > 0 && el.scrollHeight - el.clientHeight > el.scrollTop + 1,
      );
    }
  }
  function resize() {
    thu.parentElement!.className =
      css.dialog + " " + (doc() ? css.doc : css.ngang);
    do_();
    dat(p);
    batTua(true);
  }
  resize();
  const visible = () => batTua(!document.hidden);
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("resize", resize);
  thu.addEventListener("scroll", fade, true);
  it.addEventListener("change", resize);
  document.fonts.ready.then(() => {
    if (!thu.isConnected) return;
    fit();
    fade();
  });
  return {
    wait: (ms: number) =>
      it.matches
        ? Promise.resolve()
        : new Promise<void>((resolve) => setTimeout(resolve, ms)),
    open(change: boolean) {
      do_();
      lan(1, change ? 950 : 1350, "cubic-bezier(.4,.02,.12,1)");
      if (it.matches) batTua(true);
    },
    close(change: boolean) {
      const closed = lan(
        0,
        change ? 520 : 850,
        change ? "cubic-bezier(.5,0,.6,1)" : "cubic-bezier(.55,0,.35,1)",
      );
      if (it.matches) batTua(true);
      return closed;
    },
    dispose() {
      batTua(false);
      nhom.forEach((a) => a.cancel());
      window.removeEventListener("resize", resize);
      thu.removeEventListener("scroll", fade, true);
      it.removeEventListener("change", resize);
      document.removeEventListener("visibilitychange", visible);
    },
  };
}
