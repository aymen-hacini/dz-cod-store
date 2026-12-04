"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { registerPixels, rememberClickIds, schedulePageView, type PixelSet } from "@/lib/track";

/**
 * Registers a pixel set for the current page. prio 0 = store-wide, 1 = product / landing page
 * (wins while mounted). Sends PageView once per navigation to the winning set.
 */
export function Pixels({ prio, set }: { prio: number; set: PixelSet }) {
  const path = usePathname();
  const key = JSON.stringify(set);
  useEffect(() => {
    rememberClickIds();
    const off = registerPixels(prio, JSON.parse(key) as PixelSet);
    return off;
  }, [prio, key]);
  useEffect(() => {
    schedulePageView(path);
  }, [path, key]);
  return null;
}
