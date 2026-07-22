/** @type {import('next').NextConfig} */
const nextConfig = {
  // Shiki ships a WASM engine + grammars; keep it external so Next doesn't try
  // to bundle it into the server build.
  serverExternalPackages: ["shiki"],
  images: {
    // Notes may reference images committed to the repo; allow GitHub's raw host.
    remotePatterns: [
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "user-images.githubusercontent.com" },
      { protocol: "https", hostname: "github.com" },
    ],
  },
};

export default nextConfig;
