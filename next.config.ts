import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

const nextConfig: NextConfig = {
    reactStrictMode: true,
    // Images are served from /public and referenced with explicit dimensions.
    // Next's image optimizer is not used because the site runs on Workers and
    // does not have an Images binding provisioned by default.
    images: {
        unoptimized: true,
    },
    experimental: {
        optimizePackageImports: [
            'lucide-react',
            'motion',
            'rehype-slug',
            'shiki',
        ],
        // No upgrade reminders appended to AGENTS.md (see `agentRules` below).
        agentUpgrade: false,
    },
    // AGENTS.md in this repository is the owner's policy file. Keep `next dev`
    // from appending its managed block to it on every start.
    agentRules: false,
};

// Makes Cloudflare bindings (D1, vars, secrets) available inside `next dev`.
initOpenNextCloudflareForDev();

export default nextConfig;
