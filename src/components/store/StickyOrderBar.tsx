"use client";
import { useEffect, useState } from "react";

/** Black "order now" bar pinned to the bottom, hidden while the form is on screen. */
export function StickyOrderBar({ label = "اطلب الآن", target = "order-form" }: { label?: string; target?: string }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = document.getElementById(target);
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setHidden(e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [target]);
  return (
    <div className={`fixed inset-x-0 bottom-0 z-40 p-3 transition-transform duration-300 ${hidden ? "translate-y-full" : ""}`}>
      <button
        onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" })}
        className="cta-live mx-auto flex w-full max-w-xl items-center justify-center gap-2 rounded-2xl bg-brand py-4 text-lg font-extrabold text-white outline-solid outline-4 outline-white active:scale-[.97]"
      >
        <BagIcon className="cta-icon size-5" />
        {label}
      </button>
    </div>
  );
}

export function BagIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M7 7V6a5 5 0 0 1 10 0v1h2.2a1 1 0 0 1 1 .9l1.1 12A2 2 0 0 1 19.3 22H4.7a2 2 0 0 1-2-2.1l1.1-12a1 1 0 0 1 1-.9H7Zm2 0h6V6a3 3 0 0 0-6 0v1Zm-1 4a1 1 0 0 0 2 0V9H8v2Zm6 0a1 1 0 0 0 2 0V9h-2v2Z" />
    </svg>
  );
}
