import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Cohorta | Commit together",
  description: "Make a commitment with your group. Show up, complete it, and share the rewards.",
  applicationName: "Cohorta",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
