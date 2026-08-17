/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // antd and its icon set ship large barrel files; this keeps imports tree-shaken.
  experimental: {
    optimizePackageImports: ['antd', '@ant-design/icons', 'lucide-react'],
  },
}

export default nextConfig
