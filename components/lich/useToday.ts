import { useEffect, useState } from "react";
import { homNayVN } from "@/utils/lich-viet/viec-ho";
import { iso } from "./ngay";

export function useToday(initial: string) {
  const [today, setToday] = useState(initial);
  useEffect(() => {
    let timer: number;
    function check() {
      window.clearTimeout(timer);
      setToday(iso(homNayVN()));
      timer = window.setTimeout(check, 60050 - (Date.now() % 60000));
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}
