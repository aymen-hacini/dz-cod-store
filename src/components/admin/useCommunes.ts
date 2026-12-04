"use client";
import { useEffect, useState } from "react";
import { api } from "./api";

export type CommuneOpt = { id: number; nameAr: string };

export function useCommunes(wilayaCode: number | "" | null | undefined) {
  const [data, setData] = useState<{ code: number; items: CommuneOpt[] } | null>(null);
  useEffect(() => {
    if (!wilayaCode) return;
    let off = false;
    api<{ items: CommuneOpt[] }>(`/locations/wilayas/${wilayaCode}/communes`).then((r) => !off && setData({ code: wilayaCode, items: r.items }));
    return () => {
      off = true;
    };
  }, [wilayaCode]);
  return data && data.code === wilayaCode ? data.items : [];
}
