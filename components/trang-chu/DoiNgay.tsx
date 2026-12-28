"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { homNayVN } from "@/utils/lich-viet/viec-ho";
import { iso } from "../lich/ngay";
export default function DoiNgay({ day, show }: { day: string; show: boolean }) {
  const router = useRouter();
  useEffect(() => {
    function check() {
      if (!document.hidden && navigator.onLine && iso(homNayVN()) !== day)
        router.refresh();
    }
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [day, router]);
  useEffect(() => {
    if (!show || window.parent === window) return;
    const page = document.documentElement;
    let timer: number | undefined;
    function turn(active: boolean) {
      window.clearTimeout(timer);
      if (active) {
        delete page.dataset.nghi;
        timer = window.setTimeout(
          () => window.parent.postMessage("xong", location.origin),
          60000,
        );
      } else page.dataset.nghi = "1";
      document.dispatchEvent(new Event("nghi"));
    }
    function receive(e: MessageEvent) {
      if (e.origin !== location.origin || e.source !== window.parent) return;
      if (e.data === "bat-dau" || e.data === "nghi") turn(e.data === "bat-dau");
    }
    turn(false);
    window.addEventListener("message", receive);
    window.parent.postMessage("san-sang", location.origin);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", receive);
      delete page.dataset.nghi;
    };
  }, [show]);
  return null;
}
