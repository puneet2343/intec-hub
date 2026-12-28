import type { NextConfig } from "next";

const headers = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" }, // a concept project must not show up in Google
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } }, // a 4 MB file and the form around it
  headers: async () => [{ source: "/:path*", headers }],
};

export default nextConfig;
