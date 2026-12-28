"use client";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { cheDoNgay } from "@/utils/lich-viet/viec-ho";
import { parseDay } from "./ngay";
import { useToday } from "./useToday";
import type { DuLieu } from "./du-lieu";
import type { Person, Relationship } from "@/types";
import LichTV from "../trinh-chieu/lich/LichTV";
import Hall from "../trinh-chieu/cay/Hall";
import { MemberListProvider } from "@/context/MemberListContext";
import css from "../trinh-chieu/cay/tree.module.css";

import s from "./tv.module.css";

type Screen = "calendar" | "tree";
export default function TrinhChieu({
  data,
  home,
  tree,
}: {
  data: DuLieu;
  home: ReactNode;
  tree: { persons: Person[]; relationships: Relationship[] } | null;
}) {
  const router = useRouter();
  const today = useToday(data.today);
  const { kieu } = useMemo(
    () => cheDoNgay(parseDay(today), data.persons, data.customEvents),
    [data, today],
  );
  const [screen, setScreen] = useState<Screen>("tree");
  const [previous, setPrevious] = useState<Screen>();
  const [hidden, hide] = useState(false);
  const special = ["gio", "tet", "rieng"].includes(kieu);
  const [fading, fade] = useState(false);

  const [dimming, setDimming] = useState(false);
  const [slide, setSlide] = useState(0);
  const [paused, pause] = useState(false);
  const clock = useRef({ elapsed: 0, frame: 0, first: true });
  const advance = useCallback(() => {
    setDimming(false);
    fade(true);
    setPrevious(screen);
    if (screen === "calendar") setSlide((i) => (Math.floor(i / 7) + 1) * 7);
    clock.current = { elapsed: 0, frame: 0, first: false };
    setScreen(screen === "calendar" ? "tree" : "calendar");
  }, [screen]);
  // Giữ màn vừa qua trong lúc chuyển cảnh, sau đó tháo để dừng hoạt ảnh.

  useEffect(() => {
    if (!fading) return;
    const id = setTimeout(() => fade(false), 1850);
    return () => clearTimeout(id);
  }, [screen, fading]);
  // Hỏi máy chủ trước: làm mới lúc mất mạng sẽ khiến Next tải lại cả trang và trắng màn.
  const probe = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (probe.current || !navigator.onLine) return;
    const controller = new AbortController();
    probe.current = controller;
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(window.location.href, {
        method: "HEAD",
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      });
      // Tài khoản bị khóa hoặc hết phiên thì máy chủ chuyển trang: thôi chiếu.
      if (res.type === "opaqueredirect") return window.location.reload();
      if (res.ok && !controller.signal.aborted && navigator.onLine)
        router.refresh();
    } catch {
      /* Mất mạng: giữ màn đang chiếu, lần sau thử lại. */
    } finally {
      clearTimeout(timeout);
      if (probe.current === controller) probe.current = null;
    }
  }, [router]);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let disposed = false,
      pending = false;
    async function wake() {
      if (
        document.hidden ||
        !navigator.wakeLock ||
        pending ||
        (lock && !lock.released)
      )
        return;
      pending = true;
      try {
        const token = await navigator.wakeLock.request("screen");
        if (disposed || document.hidden) await token.release();
        else lock = token;
      } catch {
        /* Trình duyệt có thể từ chối khi chạy bằng pin. */
      } finally {
        pending = false;
      }
    }
    // Không có nút trên màn hình: Esc thoát toàn màn hình thì cũng thoát trình chiếu.
    let full = !!document.fullscreenElement;
    const sync = () => {
      const now = !!document.fullscreenElement;
      if (full && !now) router.replace("/dashboard");
      full = now;
    };
    wake();
    const check = setInterval(wake, 60000);
    const reload = setInterval(refresh, 15 * 60000);
    document.addEventListener("visibilitychange", wake);
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("online", refresh);
    return () => {
      disposed = true;
      probe.current?.abort();
      probe.current = null;
      void lock?.release().catch(() => {});
      clearInterval(check);
      clearInterval(reload);
      document.removeEventListener("visibilitychange", wake);
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("online", refresh);
    };
  }, [refresh, router]);
  useEffect(() => {
    if (today !== data.today) void refresh();
  }, [today, data.today, refresh]);
  useEffect(() => {
    let timer: number;
    function show() {
      hide(false);
      clearTimeout(timer);
      timer = window.setTimeout(() => hide(true), 4000);
    }
    show();
    window.addEventListener("pointermove", show);
    window.addEventListener("keydown", show);
    window.addEventListener("pointerdown", show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", show);
      window.removeEventListener("keydown", show);
      window.removeEventListener("pointerdown", show);
    };
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        advance();
      }
      if (e.code === "Space") {
        e.preventDefault();
        pause((v) => !v);
      }
      if (e.key === "Escape") {
        if (document.fullscreenElement)
          void document.exitFullscreen().catch(() => {});
        else router.replace("/dashboard");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [advance, router]);
  useEffect(() => {
    if (paused) return;
    const state = clock.current;
    let dimTimer = 0;
    let timer = 0,
      start: number | undefined;
    function stop() {
      clearTimeout(dimTimer);
      clearTimeout(timer);
      if (start !== undefined) state.elapsed += performance.now() - start;
      start = undefined;
    }
    function schedule() {
      stop();
      if (document.hidden) return;
      const end = screen === "calendar" && special ? 120000 : 60000;
      // Lượt đầu dành 6 giây cho toàn cảnh. Lượt sau chia đều phút cho 7 khung.
      const next =
        screen !== "tree"
          ? end
          : state.first
            ? 6000 + 9000 * state.frame
            : Math.round((end * (state.frame + 1)) / 7);
      start = performance.now();
      if (screen === "tree" && next < end) {
        dimTimer = window.setTimeout(
          () => setDimming(true),
          Math.max(0, next - state.elapsed - 650),
        );
      }
      timer = window.setTimeout(
        () => {
          start = undefined;
          state.elapsed = next;
          if (next >= end) {
            advance();
            return;
          }
          setDimming(false);
          state.frame++;
          setSlide((i) => i + 1);
          schedule();
        },
        Math.max(0, next - state.elapsed),
      );
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [screen, advance, special, paused]);
  const slides = {
    calendar: (
      <LichTV
        data={data}
        today={today}
        paused={paused || screen !== "calendar"}
      />
    ),
    tree: tree ? (
      <MemberListProvider initialView="hall">
        <div className={css.page} data-dimming={dimming && !paused}>
          <Hall
            persons={tree.persons}
            relationships={tree.relationships}
            canEdit={false}
            slide={slide}
            paused={paused || screen !== "tree"}
          />
        </div>
      </MemberListProvider>
    ) : (
      home
    ),
  };
  return (
    // Chạm hoặc bấm vào màn hình thì mở toàn màn hình. Phím: cách để dừng, mũi tên để chuyển, Esc để thoát.
    <div
      className={s.stage}
      data-hidden={hidden || undefined}
      onClick={() => {
        if (!document.fullscreenElement)
          document.documentElement.requestFullscreen?.().catch(() => {});
      }}
    >
      {([previous, screen] as const).map(
        (id) =>
          id &&
          (id === screen || fading) && (
            <div
              style={{
                animationPlayState: paused && !fading ? "paused" : "running",
              }}
              inert
              key={id}
              className={s.slide}
              data-tree={id === "tree" || undefined}
              data-old={id !== screen || undefined}
            >
              {slides[id]}
            </div>
          ),
      )}
    </div>
  );
}
