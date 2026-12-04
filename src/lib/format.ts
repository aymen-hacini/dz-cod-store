export function dzd(n: number | null | undefined) {
  if (n == null) return "--";
  return `${new Intl.NumberFormat("fr-DZ").format(n)} د.ج`;
}

export function slugify(input: string) {
  const s = input
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return s || `p-${Date.now().toString(36)}`;
}

export const PHONE_RE = /^0[567]\d{8}$/;
export function normalizePhone(raw: string) {
  let p = raw.replace(/[\s\-.()]/g, "");
  p = p.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (p.startsWith("+213")) p = "0" + p.slice(4);
  else if (p.startsWith("00213")) p = "0" + p.slice(5);
  else if (p.startsWith("213") && p.length === 12) p = "0" + p.slice(3);
  return p;
}

export function formatDate(d: Date | string) {
  return new Intl.DateTimeFormat("ar-DZ", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Africa/Algiers",
  }).format(new Date(d));
}
