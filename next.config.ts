import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Images are served from /public and referenced with explicit dimensions.
  // Next's image optimizer is not used because the site runs on Workers and
  // does not have an Images binding provisioned by default.
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "motion", "rehype-slug", "shiki"],
    // No upgrade reminders appended to AGENTS.md (see `agentRules` below).
    agentUpgrade: false,
  },
  // AGENTS.md in this repository is the owner's policy file. Keep `next dev`
  // from appending its managed block to it on every start.
  agentRules: false,
  /**
   * The ten posts whose original slug was not URL safe keep their old address
   * working: `/posts/<old slug>` permanently redirects to the new slug.
   */
  async redirects() {
    return [
      ["personal-macOS-apps-repository", "personal-macos-apps-repository"],
      ["use-SideStore-LiveContainer-for-unlimited-sideloading-of-ipas-on-iOS", "use-sidestore-livecontainer-for-unlimited-sideloading-of-ipas-on-ios"],
      ["%E5%9B%9B%E5%8F%A3%E4%B9%8B%E5%AE%B6", "family-of-four"], // 四口之家
      ["%E7%AC%AC%2046%20%E5%8F%B7%E6%82%A3%E8%80%85%EF%BC%9A%E7%94%9F%E5%91%BD", "patient-46-life"], // 第 46 号患者：生命
      ["%E9%97%AA%E7%83%81%E7%9A%84%E5%BF%AB%E6%84%8F", "flickering-joy"], // 闪烁的快意
      ["%E7%98%BE", "addiction"], // 瘾
      ["%E6%9C%88%E5%A4%9C", "moonlit-night"], // 月夜
      ["Girls%E2%80%99%20Talk", "girls-talk"], // Girls’ Talk
      ["%E8%AE%B02025%E5%B9%B4%E4%B8%AD%E7%A7%8B", "mid-autumn-2025"], // 记2025年中秋
      ["%E6%88%91%E7%9A%84%E6%96%B0%E5%9C%B0%E7%9B%98", "my-new-place"], // 我的新地盘
    ].map(([from, to]) => ({
      source: `/posts/${from}`,
      destination: `/posts/${to}`,
      permanent: true,
    }));
  },
};

// Makes Cloudflare bindings (D1, vars, secrets) available inside `next dev`.
initOpenNextCloudflareForDev();

export default nextConfig;
