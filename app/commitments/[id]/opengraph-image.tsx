import { ImageResponse } from "next/og";
import { getShareCard, shareCardSummary } from "@/lib/share-card";

export const runtime = "nodejs";
export const alt = "Cohorta commitment on Stellar Testnet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OgImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await getShareCard(id);
  const title = card?.title ?? "Commit together. Show up. Earn together.";
  const summary = card ? shareCardSummary(card) : "Group accountability escrow on Stellar Testnet. Testnet only, no real funds.";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#171612", color: "#fff8e7", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, letterSpacing: 4 }}>
          <span>COHORTA</span><span style={{ color: "#ffd23f" }}>STELLAR TESTNET</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: title.length > 48 ? 54 : 68, fontWeight: 800, lineHeight: 1.05 }}>{title}</div>
          <div style={{ fontSize: 30, color: "#e8e0c8" }}>{summary}</div>
        </div>
        <div style={{ fontSize: 26, color: "#ffd23f" }}>Equal test USDC deposits · daily proof · peer vote · contract settles</div>
      </div>
    ),
    size,
  );
}
