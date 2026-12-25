import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://cohorta-brown.vercel.app";
  const lastModified = new Date();
  return [
    { url: base, changeFrequency: "daily", priority: 1, lastModified },
    { url: base + "/explore", changeFrequency: "daily", priority: 0.9, lastModified },
    { url: base + "/demo", changeFrequency: "weekly", priority: 0.8, lastModified },
    { url: base + "/how-it-works", changeFrequency: "weekly", priority: 0.8, lastModified },
    { url: base + "/start", changeFrequency: "weekly", priority: 0.7, lastModified },
    { url: base + "/commitments/94a0669a-c5eb-461f-8aab-f4cdd953c3b2", changeFrequency: "daily", priority: 0.7, lastModified },
  ];
}
