import { listWilayas } from "@/server/services/locations";
import type { FormWilaya } from "@/components/store/OrderForm";

export async function formWilayas(): Promise<FormWilaya[]> {
  const rows = await listWilayas();
  return rows.map((w) => ({ code: w.code, nameAr: w.nameAr, homePrice: w.homePrice, deskPrice: w.deskAvailable ? w.deskPrice : null }));
}

export function brandStyle(color: string) {
  return {
    ["--brand" as string]: color,
    ["--brand-deep" as string]: `color-mix(in srgb, ${color} 80%, black)`,
    ["--brand-soft" as string]: `color-mix(in srgb, ${color} 7%, white)`,
  } as React.CSSProperties;
}
