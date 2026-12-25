import type { Metadata } from "next";
export const metadata: Metadata = {
  alternates: { canonical: "/dashboard" }, title: "Workspace | Cohorta", description: "Your commitments, check-ins, reviews and notifications.",
  robots: { index: false, follow: false },
  openGraph: { title: "Workspace | Cohorta", description: "Your commitments, check-ins, reviews and notifications.", url: "/dashboard", type: "website", siteName: "Cohorta", images: [{ url: "/cohorta-hero.jpg", width: 1600, height: 1067, alt: "Cohorta group commitments on Stellar Testnet" }] },
  twitter: { card: "summary_large_image", title: "Workspace | Cohorta", description: "Your commitments, check-ins, reviews and notifications.", images: ["/cohorta-hero.jpg"] },
};
import DashboardClient from "./dashboard-client";
export default function DashboardPage() { return <DashboardClient />; }
