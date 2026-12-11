import { defineCloudflareConfig } from '@opennextjs/cloudflare';

/**
 * OpenNext Cloudflare adapter configuration.
 *
 * No incremental cache override is configured: every blog route is prerendered
 * at build time and served as a static asset, so Next.js ISR storage (which
 * would require an R2 bucket or KV namespace) is unnecessary. Revalidate
 * functions are intentionally not used, so the default dummy cache is enough.
 */
export default defineCloudflareConfig({});
