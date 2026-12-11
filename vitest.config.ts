import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * Test configuration.
 *
 * Default environment is `node`; DOM tests opt in per file with the
 * `// @vitest-environment jsdom` pragma at the top of the file.
 */
export default defineConfig({
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
        },
    },
    test: {
        include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
        environment: 'node',
        restoreMocks: true,
        testTimeout: 20_000,
        hookTimeout: 20_000,
    },
});
