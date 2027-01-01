// What pages may load and where they may send things. If anything ever slipped a script into a page, it still could not
// send a visitor's journal to another site. The close-up gate maps come from OpenStreetMap; everything else is our own.
const MAPS = "https://tile.openstreetmap.org", dev = process.env.NODE_ENV !== "production";
const CSP = ["default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", `img-src 'self' data: blob: ${MAPS}`, `connect-src 'self' ${MAPS}${dev ? " ws:" : ""}`,
  "object-src 'none'", "frame-src 'none'", "frame-ancestors 'self'", "form-action 'self'", "base-uri 'none'"].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The site's first address. Old links and bookmarks lead to the same page at the new one.
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "ayaan-wildlife.vercel.app" }], destination: "https://www.wildindia.app/:path*", permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: [
        { key: "Content-Security-Policy", value: CSP },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
      ] },
      // The file name carries a version number, so it can be kept for good.
      { source: "/map/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};
export default nextConfig;
