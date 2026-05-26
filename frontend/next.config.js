/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify:       true,
  poweredByHeader: false,

  images: {
    domains: [
      "genzplug-media.s3.us-east-1.amazonaws.com",
      "lh3.googleusercontent.com",   // Google avatars
      "avatars.githubusercontent.com",
      "pbs.twimg.com",
      "i.ytimg.com",                 // YouTube thumbnails
    ],
    formats: ["image/webp"],
  },

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options",        value: "DENY" },
          { key: "X-Content-Type-Options",  value: "nosniff" },
          { key: "Referrer-Policy",         value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy",      value: "camera=(self), microphone=(self), geolocation=(self)" },
        ],
      },
    ];
  },

  async rewrites() {
    return [
      // Proxy /api/* → backend during dev to avoid CORS
      ...(process.env.NODE_ENV === "development"
        ? [{ source: "/api/:path*", destination: `${process.env.NEXT_PUBLIC_API_URL}/api/:path*` }]
        : []),
    ];
  },

  webpack(config) {
    // Allow importing SVGs as React components
    config.module.rules.push({
      test: /\.svg$/,
      use:  ["@svgr/webpack"],
    });
    return config;
  },
};

module.exports = nextConfig;
