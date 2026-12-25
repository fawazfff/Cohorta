import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cohorta", short_name: "Cohorta",
    description: "Group accountability escrow on Stellar. Testnet demo live; Mainnet creation gated until audit. Commit together, show up, earn together.",
    start_url: "/", display: "standalone",
    background_color: "#f7f8fc", theme_color: "#17213d",
    icons: [{ src: "/cohorta-mark.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
