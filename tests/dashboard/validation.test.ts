import { describe, expect, it } from 'vitest';

import {
    BAN_REASON_MAX,
    formString,
    validateBanReason,
    validateId,
    validateUserRole,
    validateUserStatus,
} from '@/features/dashboard/lib/validation';

const VALID_UUID = '0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b';

describe('validateId', () => {
    it('accepts a stored id and rejects anything a client could smuggle in', () => {
        expect(validateId(VALID_UUID)).toEqual({ ok: true, value: VALID_UUID });
        // Opaque TEXT primary keys: seeded and imported rows are not UUIDs.
        expect(validateId('seed_ann_1').ok).toBe(true);
        for (const raw of [
            null,
            '',
            '1 OR 1=1',
            '../etc/passwd',
            'a b',
            '1'.repeat(80),
        ]) {
            expect(validateId(raw).ok).toBe(false);
        }
    });
});

describe('validateUserRole / validateUserStatus', () => {
    it('only accepts the two known roles and statuses', () => {
        expect(validateUserRole('admin')).toEqual({ ok: true, value: 'admin' });
        expect(validateUserRole('user')).toEqual({ ok: true, value: 'user' });
        expect(validateUserRole('superadmin').ok).toBe(false);
        expect(validateUserRole(null).ok).toBe(false);

        expect(validateUserStatus('banned')).toEqual({
            ok: true,
            value: 'banned',
        });
        expect(validateUserStatus('active')).toEqual({
            ok: true,
            value: 'active',
        });
        expect(validateUserStatus('deleted').ok).toBe(false);
    });
});

describe('validateBanReason', () => {
    it('requires a reason with a minimum length', () => {
        expect(validateBanReason('').ok).toBe(false);
        expect(validateBanReason('a').ok).toBe(false);
        expect(validateBanReason(null).ok).toBe(false);
        expect(validateBanReason(' 垃圾链接 ')).toEqual({
            ok: true,
            value: '垃圾链接',
        });
    });

    it('caps the reason length at the shared limit', () => {
        const tooLong = 'x'.repeat(BAN_REASON_MAX + 1);
        expect(validateBanReason(tooLong).ok).toBe(false);
        expect(validateBanReason('x'.repeat(BAN_REASON_MAX)).ok).toBe(true);
    });
});

describe('formString', () => {
    it('returns trimmed text and an empty string for missing fields', () => {
        const formData = new FormData();
        formData.set('reason', '  spam  ');
        expect(formString(formData, 'reason')).toBe('spam');
        expect(formString(formData, 'missing')).toBe('');
    });
});
