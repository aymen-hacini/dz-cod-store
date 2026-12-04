"use client";
import { useEffect } from "react";
import { track } from "@/lib/track";

/** Sends ViewContent once when a product or landing page is shown. */
export function TrackView({ id, name, price }: { id: number; name: string; price: number }) {
  useEffect(() => {
    // Pixels load after hydration; wait a moment so the event isn't lost.
    const t = setTimeout(() => track("ViewContent", { content_ids: [String(id)], content_name: name, content_type: "product", value: price }), 1200);
    return () => clearTimeout(t);
  }, [id, name, price]);
  return null;
}
