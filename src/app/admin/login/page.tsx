"use client";
import { useState } from "react";
import { api } from "@/components/admin/api";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid min-h-screen place-items-center bg-ink px-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-[24px] bg-white p-7 shadow-2xl"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            await api("/auth/login", { method: "POST", json: { email, password, cookie: true } });
            const next = new URLSearchParams(window.location.search).get("next");
            window.location.href = next?.startsWith("/admin") ? next : "/admin";
          } catch (e) {
            setErr(e instanceof Error ? e.message : "خطأ");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1 className="text-xl font-extrabold text-center">تسجيل الدخول</h1>
        <input className="h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand focus:ring-4 focus:ring-brand/15" type="email" placeholder="البريد الإلكتروني" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="h-11 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-brand focus:ring-4 focus:ring-brand/15" type="password" placeholder="كلمة المرور" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <p className="text-sm text-red-600 font-semibold">{err}</p>}
        <button disabled={busy} className="h-11 w-full rounded-xl bg-brand font-bold text-white hover:bg-brand-deep disabled:opacity-60">{busy ? "..." : "دخول"}</button>
      </form>
    </div>
  );
}
