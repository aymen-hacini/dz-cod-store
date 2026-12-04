import { NextResponse } from "next/server";
import { syncShipments } from "@/server/services/orders";

export const maxDuration = 60;

/** Called by Vercel Cron (see vercel.json). Protected by CRON_SECRET when it is set. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: { code: "unauthorized", message: "unauthorized" } }, { status: 401 });
  }
  const res = await syncShipments();
  return NextResponse.json(res);
}
