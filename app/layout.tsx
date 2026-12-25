import type { Metadata } from "next";
import "./globals.css";
import { SiteEffects } from "./components/SiteEffects";
import { WalletProvider } from "./components/WalletProvider";
import NetworkGate from "./components/NetworkGate";
export const metadata: Metadata = {
 metadataBase: new URL("https://cohorta-brown.vercel.app"),
 title: "Cohorta | Commit together",
 description: "Make a commitment with your group on Stellar Testnet or Mainnet. Show up, complete it, and share the USDC pool.",
 alternates: { canonical: "/" },
 applicationName: "Cohorta",
 icons: { icon: [{ url: "/cohorta-mark.svg", type: "image/svg+xml" }], shortcut: "/cohorta-mark.svg" },
 openGraph: { title: "Cohorta", description: "Commit together. Show up. Earn together.", type: "website", url: "/", siteName: "Cohorta", images: [{ url: "/cohorta-hero.jpg", width: 1600, height: 1067, alt: "Cohorta group commitments on Stellar Testnet" }] },
 twitter: { card: "summary_large_image", title: "Cohorta", description: "Commit together. Show up. Earn together.", images: ["/cohorta-hero.jpg"] },
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><a className="skip-link" href="#main-content">Skip to content</a><div id="main-content" tabIndex={-1}><WalletProvider><NetworkGate/>{children}<SiteEffects/></WalletProvider></div></body></html>;}
