import { useEffect, useState } from "react";
import { toIsoDate } from "@/lib/utils";

export function useLocalDay() {
  const [day, setDay] = useState(() => toIsoDate(new Date()));
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      const now = new Date();
      setDay(toIsoDate(now));
      const next = new Date(now);
      next.setHours(24, 0, 0, 0);
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, next.getTime() - now.getTime());
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return day;
}
