"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api";
import { Button, Modal, Toggle, cx, useToast } from "./ui";
import { playCashRegister, unlockAudio } from "./cashRegister";

const SOUND_KEY = "admin-order-sound";
const isIos = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function swRegistration() {
  return navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin/" });
}

/**
 * Runs inside the admin while it is open: watches for new orders (polling + messages from the
 * service worker when a push arrives) and rings the cash register.
 */
export function useOrderAlerts() {
  const toast = useToast();
  const last = useRef<number | null>(null);

  const check = useCallback(async () => {
    try {
      const r = await api<{ id: number; total: number; customerName: string | null }>("/admin/orders/latest");
      if (last.current === null) {
        last.current = r.id; // first look: remember, don't ring for old orders
        return;
      }
      if (r.id > last.current) {
        const n = r.id - last.current;
        last.current = r.id;
        if (localStorage.getItem(SOUND_KEY) !== "off") playCashRegister();
        toast(n > 1 ? `🛒 ${n} طلبات جديدة` : `🛒 طلب جديد #${r.id}${r.customerName ? `: ${r.customerName}` : ""}`);
        window.dispatchEvent(new CustomEvent("orders:new", { detail: { id: r.id } }));
      }
    } catch {
      /* offline or logged out: try again later */
    }
  }, [toast]);

  useEffect(() => {
    check();
    const id = setInterval(() => document.visibilityState === "visible" && check(), 15_000);
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      check();
      (navigator as unknown as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    // the first tap anywhere unlocks sound on iPhone
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    // a push arrived while the app is open
    const onMsg = (e: MessageEvent) => e.data?.type === "new-order" && check();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onMsg);
      swRegistration().catch(() => {});
    }
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pointerdown", unlock);
      if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("message", onMsg);
    };
  }, [check]);
}

type PushState = "loading" | "unsupported" | "install" | "denied" | "off" | "on";

/** Bell button + settings sheet: turn on phone notifications, sound, and send a test. */
export function AlertsButton({ dark }: { dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<PushState>("loading");

  const refresh = useCallback(async () => {
    if (!pushSupported()) return setState(isIos() && !isStandalone() ? "install" : "unsupported");
    if (Notification.permission === "denied") return setState("denied");
    try {
      const reg = await swRegistration();
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    } catch {
      setState("unsupported");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="إشعارات الطلبات"
        className={cx("relative grid size-9 place-items-center rounded-full transition", dark ? "text-slate-300 hover:bg-white/10" : "text-ink hover:bg-slate-100")}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {state !== "on" && state !== "loading" && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-amber-400 ring-2 ring-white" />}
      </button>
      {/* portal: the sticky header's blur would otherwise trap the fixed modal inside it */}
      {open &&
        createPortal(
          <Modal open onClose={() => setOpen(false)} title="إشعارات الطلبات">
            <AlertsSettings state={state} refresh={refresh} />
          </Modal>,
          document.body,
        )}
    </>
  );
}

function AlertsSettings({ state, refresh }: { state: PushState; refresh: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState(() => typeof window === "undefined" || localStorage.getItem(SOUND_KEY) !== "off");

  async function enable() {
    setBusy(true);
    try {
      unlockAudio();
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        await refresh();
        return toast("لم يتم السماح بالإشعارات", "err");
      }
      const reg = await swRegistration();
      await navigator.serviceWorker.ready;
      const { publicKey } = await api<{ publicKey: string }>("/admin/push");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
      await api("/admin/push/subscription", { method: "POST", json: sub.toJSON() });
      toast("تم تفعيل الإشعارات على هذا الجهاز");
      await refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "تعذر التفعيل", "err");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await swRegistration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api("/admin/push/subscription", { method: "DELETE", json: { endpoint: sub.endpoint } }).catch(() => {});
        await sub.unsubscribe();
      }
      toast("تم إيقاف الإشعارات على هذا الجهاز");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const r = await api<{ sent: number }>("/admin/push/test", { method: "POST" });
      toast(r.sent ? "أرسلنا إشعارا تجريبيا، سيصلك خلال ثوان" : "لا يوجد جهاز مفعل", r.sent ? undefined : "err");
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطأ", "err");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h3 className="font-extrabold text-ink">إشعار على الهاتف عند كل طلب</h3>
        {state === "loading" && <p className="text-sm text-slate-500">...</p>}
        {state === "install" && (
          <div className="rounded-2xl bg-brand-soft p-4 text-sm leading-relaxed text-ink">
            <p className="font-bold">على الآيفون، الإشعارات تعمل من تطبيق الشاشة الرئيسية فقط:</p>
            <ol className="mt-2 list-decimal space-y-1 pr-5">
              <li>افتح هذه الصفحة في Safari.</li>
              <li>اضغط زر المشاركة <span aria-hidden>⬆︎</span> في الأسفل.</li>
              <li>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».</li>
              <li>افتح تطبيق «طلباتي» من الأيقونة، ثم اضغط هنا على تفعيل الإشعارات.</li>
            </ol>
            <p className="mt-2 text-xs text-slate-500">يتطلب iOS 16.4 أو أحدث.</p>
          </div>
        )}
        {state === "unsupported" && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">هذا المتصفح لا يدعم الإشعارات. على الآيفون استعمل Safari وأضف الصفحة إلى الشاشة الرئيسية.</p>}
        {state === "denied" && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            الإشعارات ممنوعة لهذا التطبيق. فعّلها من الإعدادات ← الإشعارات ← طلباتي، ثم ارجع هنا.
          </p>
        )}
        {state === "off" && (
          <Button className="w-full" loading={busy} onClick={enable}>
            🔔 فعّل الإشعارات على هذا الجهاز
          </Button>
        )}
        {state === "on" && (
          <div className="space-y-2">
            <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-700">✓ الإشعارات مفعلة على هذا الجهاز</p>
            <div className="flex gap-2">
              <Button className="flex-1" variant="secondary" loading={busy} onClick={test}>أرسل إشعارا تجريبيا</Button>
              <Button variant="ghost" disabled={busy} onClick={disable}>إيقاف</Button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-slate-100 pt-4">
        <h3 className="font-extrabold text-ink">صوت آلة النقود</h3>
        <Toggle
          checked={sound}
          onChange={(v) => {
            setSound(v);
            localStorage.setItem(SOUND_KEY, v ? "on" : "off");
            if (v) {
              unlockAudio();
              playCashRegister();
            }
          }}
          label="شغّل صوت «كا-تشينغ» عند وصول طلب والتطبيق مفتوح"
        />
        <Button variant="secondary" size="sm" onClick={() => { unlockAudio(); playCashRegister(); }}>▶ جرب الصوت</Button>
        <p className="text-xs leading-relaxed text-slate-500">
          عندما يكون التطبيق مغلقا يصلك الإشعار بصوت الإشعارات العادي للآيفون، لأن Apple لا تسمح للتطبيقات المثبتة من المتصفح بصوت خاص. صوت آلة النقود يشتغل عندما يكون التطبيق مفتوحا.
        </p>
      </section>
    </div>
  );
}
