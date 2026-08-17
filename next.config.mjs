/** @type {import('next').NextConfig} */
const nextConfig = {
  /*
   * A production build run while `next dev` is live will otherwise write over
   * the dev server's own module cache in .next, and the dev server carries on
   * serving the half-replaced modules — which surfaces as an import that has
   * inexplicably stopped being a function. Verification builds set
   * NEXT_BUILD_DIR so the two never share a directory.
   */
  distDir: process.env.NEXT_BUILD_DIR || '.next',
  reactStrictMode: true,
  // antd and its icon set ship large barrel files; this keeps imports tree-shaken.
  experimental: {
    optimizePackageImports: ['antd', '@ant-design/icons', 'lucide-react'],
  },
}

export default nextConfig
