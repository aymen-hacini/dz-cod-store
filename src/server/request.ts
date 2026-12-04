/** Helpers to read the visitor's IP and ad-click cookies from a request. */
export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
}

function cookie(req: Request, name: string) {
  const m = req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** First-party cookies set by the Meta/TikTok pixels (and our ttclid cookie). */
export function trackingCookies(req: Request) {
  return { fbp: cookie(req, "_fbp"), fbc: cookie(req, "_fbc"), ttp: cookie(req, "_ttp"), ttclid: cookie(req, "ttclid") };
}
