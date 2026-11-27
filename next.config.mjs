/** @type {import('next').NextConfig} */
// 정적 사이트(output: "export"). GitHub Pages 프로젝트 페이지에 올릴 땐
// NEXT_PUBLIC_BASE_PATH=/저장소이름 으로 빌드하세요. 루트 도메인이면 비워 두면 됩니다.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig = {
  reactStrictMode: true,
  output: "export",
  images: { unoptimized: true },
  basePath,
  trailingSlash: true,
};

export default nextConfig;
