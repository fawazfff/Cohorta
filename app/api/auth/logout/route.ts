import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const token = request.cookies.get("cohorta_session")?.value;
  if (token) {
    const hash = createHash("sha256").update(token).digest("hex");
    try {
      await getDb().query("UPDATE wallet_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL", [hash]);
    } catch (error) {
      console.error("session revoke failed", error);
      return NextResponse.json({ error: "Could not close this session." }, { status: 503 });
    }
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set("cohorta_session", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
