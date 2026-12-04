import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/Shell";
import { getAdminFromCookies } from "@/server/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "لوحة التحكم", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAdminFromCookies();
  if (!admin) redirect("/admin/login");
  return <AdminShell adminName={admin.name}>{children}</AdminShell>;
}
