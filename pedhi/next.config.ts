import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // the floating dev badge sits over the phone tab bar during demos
  serverExternalPackages: ["@libsql/client", "libsql"],
  poweredByHeader: false,
  // Nobody may frame Pedhi (a hidden page could steal clicks), and private links never leak to other sites.
  headers: async () => [{ source: "/:path*", headers: [
    { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "same-origin" }, { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
  ] }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
