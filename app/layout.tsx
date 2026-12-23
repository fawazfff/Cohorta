import type { Metadata } from "next";
import "./globals.css";
import { SiteEffects } from "./components/SiteEffects";
import { WalletProvider } from "./components/WalletProvider";
export const metadata: Metadata = {
 title: "Cohorta | Commit together",
 description: "Make a commitment with your group. Show up, complete it, and share the rewards.",
 applicationName: "Cohorta",
 icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }], shortcut: "/favicon.svg" },
 openGraph: { title: "Cohorta", description: "Commit together. Show up. Earn together.", type: "website" },
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><WalletProvider>{children}<SiteEffects/></WalletProvider></body></html>;}
