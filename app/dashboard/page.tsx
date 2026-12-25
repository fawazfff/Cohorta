import type { Metadata } from "next";
export const metadata: Metadata = {
  alternates: { canonical: "/dashboard" }, title: "Workspace | Cohorta", description: "Your commitments, check-ins, reviews and notifications." };
import DashboardClient from "./dashboard-client";
export default function DashboardPage() { return <DashboardClient />; }
