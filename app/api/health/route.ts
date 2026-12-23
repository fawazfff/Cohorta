import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const runtime = "nodejs";
export async function GET() { try { const sql = getDb(); const result = await sql`SELECT current_database() AS database, current_timestamp AS checked_at`; return NextResponse.json({ ok: true, database: result[0]?.database, checkedAt: result[0]?.checked_at }); } catch (error) { return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Database check failed" }, { status: 503 }); } }
