"use client";
import { useState } from "react";
import { api } from "@/components/admin/api";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="min-h-screen grid place-items-center bg-stone-100 px-4">
      <form
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm border border-stone-200 space-y-4"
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
        <input className="w-full h-11 rounded-lg border border-stone-300 px-3" type="email" placeholder="البريد الإلكتروني" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="w-full h-11 rounded-lg border border-stone-300 px-3" type="password" placeholder="كلمة المرور" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err && <p className="text-sm text-red-600 font-semibold">{err}</p>}
        <button disabled={busy} className="w-full h-11 rounded-lg bg-stone-900 text-white font-bold disabled:opacity-60">{busy ? "..." : "دخول"}</button>
      </form>
    </div>
  );
}
