import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Origin of an env-configured endpoint, for CSP connect-src. The browser
// talks directly to Horizon/Soroban RPC (lib/stellar-actions.ts) and PUTs
// evidence files to a presigned URL on the S3-compatible evidence endpoint
// (lib/evidence-storage.ts, forcePathStyle, so the endpoint host is the
// upload host). Deriving these from the same env vars the app uses keeps
// the policy correct if an endpoint is overridden; malformed values are
// ignored rather than breaking the whole policy.
function envOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:", "ws:", "wss:"].includes(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

const connectOrigins = [
  ...new Set(
    [
      "https://horizon-testnet.stellar.org",
      "https://soroban-testnet.stellar.org",
      "https://horizon.stellar.org",
      "https://soroban-rpc.mainnet.stellar.gateway.fm",
      envOrigin(process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL),
      envOrigin(process.env.NEXT_PUBLIC_STELLAR_RPC_URL),
      envOrigin(process.env.NEXT_PUBLIC_STELLAR_MAINNET_HORIZON_URL),
      envOrigin(process.env.NEXT_PUBLIC_STELLAR_MAINNET_RPC_URL),
      envOrigin(process.env.AWS_ENDPOINT_URL_S3),
    ].filter((origin): origin is string => Boolean(origin)),
  ),
];

// Enforced, not report-only: the resource inventory is small and known.
// Everything is first-party (no external scripts, fonts, analytics or
// embeds); the only third-party loads are wallet-kit icons, the Albedo
// wallet iframe/popup, Horizon/RPC calls and the evidence upload above,
// each allowed explicitly below. A report-only period would only delay
// protection without surfacing anything the inventory does not already
// cover. The known weakness is 'unsafe-inline' for script/style, which
// Next.js requires for its inline bootstrap scripts and React inline
// styles without a nonce pipeline (middleware nonces would force dynamic
// rendering on every page); even so, this policy blocks external script
// injection, framing, object/base/form hijacking and exfiltration to
// arbitrary connect/img hosts. Dev-only allowances ('unsafe-eval' and ws:
// for HMR) are never sent in production. COEP is deliberately omitted: it
// would block the Albedo iframe and wallet icons, which send no CORP.
const contentSecurityPolicy = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' permits WebAssembly compilation (wallet/SDK code)
  // without allowing JS eval.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Wallet-kit module icons are served from stellar.creit.tech (Scopuly's
  // from scopuly.com); data:/blob: cover inline placeholders and previews.
  "img-src 'self' data: blob: https://stellar.creit.tech https://scopuly.com",
  "font-src 'self' data:",
  `connect-src 'self' ${connectOrigins.join(" ")}${isDev ? " ws: wss:" : ""}`,
  // Albedo signs via a hidden iframe + popup on albedo.link; the other
  // popup-based wallet modules are allowed defensively so a wallet flow
  // is never the thing CSP breaks.
  "frame-src https://albedo.link https://extension.scopuly.com https://ghostsig.dev https://lobstr.co",
  "worker-src 'self' blob:",
  "media-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "manifest-src 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // same-origin-allow-popups, not same-origin: Albedo and other wallet
  // modules open cross-origin popups and talk to them via postMessage /
  // window.opener, which plain same-origin would sever.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // Nothing here is meant to be embedded cross-origin. Social/OG crawlers
  // fetch server-side and are unaffected by CORP.
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    // Browsers and crawlers still probe /favicon.ico; serve the SVG mark.
    return [{ source: "/favicon.ico", destination: "/favicon.svg" }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // Stable public brand assets: cache a day, revalidate in background
        // instead of revalidating on every visit.
        source: "/:file(cohorta-hero.jpg|cohorta-mark.svg)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
