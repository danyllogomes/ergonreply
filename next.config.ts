import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  turbopack: {
    root: process.cwd(),
  },
  // The product moved from reply.ergon.business to tessera.ergon.business.
  // Pages and tracked links on the old address go to the new one; /api stays
  // answering there, because Meta and Zernio do not follow a redirect when
  // they deliver a webhook.
  async redirects() {
    const has = [{ type: "host" as const, value: "reply.ergon.business" }];
    return [
      { source: "/", has, permanent: false, destination: "https://tessera.ergon.business/" },
      { source: "/:path((?!api/).*)", has, permanent: false, destination: "https://tessera.ergon.business/:path" },
    ];
  },
};

export default nextConfig;
