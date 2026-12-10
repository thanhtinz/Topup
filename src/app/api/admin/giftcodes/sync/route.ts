import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { readGiftcodeSyncState, runGiftcodeSync } from "@/lib/giftcodes";

async function guard() {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return null;
  return user;
}

export async function GET() {
  if (!(await guard())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await readGiftcodeSyncState());
}

export async function POST() {
  if (!(await guard())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const cur = await readGiftcodeSyncState();
  if (cur.status === "running" && Date.now() - cur.startedAt < 15 * 60 * 1000) return NextResponse.json(cur);
  void runGiftcodeSync(40);
  return NextResponse.json({ ...cur, status: "running", startedAt: Date.now(), finishedAt: 0, processed: 0, imported: 0, message: "" });
}
