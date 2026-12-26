"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { homNayVN, solarText } from "@/utils/lich-viet/viec-ho";
export default function DoiNgay({ day, show }: { day: string; show: boolean }) {
  const router = useRouter();
  useEffect(() => {
    function check() {
      if (!document.hidden && solarText(homNayVN()) !== day) router.refresh();
    }
    const timer = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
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
