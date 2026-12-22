/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The share-image routes read these font files at runtime; make sure serverless bundles include them.
  outputFileTracingIncludes: { "/og/**": ["./assets/fonts/**"] },
  // Old reader links (/?v=..., /?book=..., /?end) now live at /read.
  async redirects() {
    return ["v", "book", "end"].map((key) => ({ source: "/", has: [{ type: "query", key }], destination: "/read", permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // Everything except the embeddable verse card refuses to be framed.
      { source: "/((?!embed/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
};
export default nextConfig;
