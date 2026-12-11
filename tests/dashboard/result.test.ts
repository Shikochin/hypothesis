import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    DATABASE_UNAVAILABLE_MESSAGE,
    attempt,
} from '@/features/dashboard/lib/result';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('attempt', () => {
    it('returns the loaded value on success', async () => {
        const loaded = await attempt(async () => ({ total: 3 }));
        expect(loaded).toEqual({ ok: true, data: { total: 3 } });
    });

    it('turns a rejection into an explicit failure instead of a fake zero', async () => {
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        const loaded = await attempt(async () => {
            throw new Error('D1_ERROR: no such table: users');
        });

        expect(loaded.ok).toBe(false);
        if (!loaded.ok) {
            expect(loaded.message).toBe(DATABASE_UNAVAILABLE_MESSAGE);
            // The driver message is logged, never rendered.
            expect(loaded.message).not.toContain('no such table');
        }
        expect(consoleError).toHaveBeenCalledOnce();
        expect(consoleError.mock.calls[0]?.[0]).toContain('no such table');
    });

    it('accepts a caller supplied message', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const loaded = await attempt(async () => {
            throw new Error('boom');
        }, '内容索引读取失败');
        expect(loaded).toEqual({ ok: false, message: '内容索引读取失败' });
    });
});
