/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The share-image routes read these font files at runtime; make sure serverless bundles include them.
  outputFileTracingIncludes: { "/og/**": ["./assets/fonts/**"] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};
export default nextConfig;
