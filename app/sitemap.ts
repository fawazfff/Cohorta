import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://cohorta-brown.vercel.app";
  return ["", "/explore", "/demo", "/how-it-works", "/start"].map(path => ({ url: base + path, changeFrequency: "daily" as const, priority: path === "" ? 1 : 0.8 }));
}
