/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['three', '@react-three/fiber', '@react-three/drei', '@react-spring/three'],
  reactStrictMode: true,
};

export default nextConfig;
