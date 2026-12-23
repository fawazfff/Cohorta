import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ user: null });
    return NextResponse.json({ user: { id: user.id, address: user.wallet_address, displayName: user.display_name } });
  } catch (error) {
    console.error("session lookup failed", error);
    return NextResponse.json({ error: "Could not load your session." }, { status: 503 });
  }
}
