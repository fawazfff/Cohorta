import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getDb();
    const result = await sql`SELECT current_database() AS database, current_timestamp AS checked_at`;
    return NextResponse.json(
      { ok: true, database: result[0]?.database, checkedAt: result[0]?.checked_at },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    // Keep connection details, hostnames and SQL errors out of the public response.
    console.error("health database check failed", error);
    return NextResponse.json(
      { ok: false, error: "Database unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
