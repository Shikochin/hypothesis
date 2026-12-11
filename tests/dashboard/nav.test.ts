import { describe, expect, it } from 'vitest';

import {
    ADMIN_NAV,
    isActiveNav,
    OVERVIEW_NAV_ITEM,
    resolveSection,
} from '@/features/dashboard/lib/nav';

describe('ADMIN_NAV', () => {
    it('exposes every dashboard route exactly once, starting with the overview', () => {
        const hrefs = ADMIN_NAV.map((item) => item.href);
        expect(hrefs[0]).toBe('/admin');
        expect(new Set(hrefs).size).toBe(hrefs.length);
        expect(hrefs).toEqual([
            '/admin',
            '/admin/annotations',
            '/admin/comments',
            '/admin/users',
            '/admin/reports',
            '/admin/activity',
        ]);
        expect(hrefs).not.toContain('/admin/settings');
    });

    it('gives every item a label, a description and an icon', () => {
        for (const item of ADMIN_NAV) {
            expect(item.label.length).toBeGreaterThan(0);
            expect(item.description.length).toBeGreaterThan(0);
            expect(typeof item.icon).toBe('object');
        }
    });
});

describe('isActiveNav', () => {
    it('matches the overview only on its own path', () => {
        expect(isActiveNav('/admin', '/admin')).toBe(true);
        expect(isActiveNav('/admin', '/admin/')).toBe(true);
        expect(isActiveNav('/admin', '/admin/annotations')).toBe(false);
    });

    it('matches a section on its own path and on child routes', () => {
        expect(isActiveNav('/admin/annotations', '/admin/annotations')).toBe(
            true,
        );
        expect(
            isActiveNav(
                '/admin/annotations',
                '/admin/annotations/0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b',
            ),
        ).toBe(true);
        expect(
            isActiveNav('/admin/annotations', '/admin/annotations-archive'),
        ).toBe(false);
        expect(isActiveNav('/admin/users', '/admin/reports')).toBe(false);
    });
});

describe('resolveSection', () => {
    it('resolves a list route to its own title and breadcrumb step', () => {
        const section = resolveSection('/admin/users');
        expect(section.item.href).toBe('/admin/users');
        expect(section.title).toBe('用户');
        expect(section.isDetail).toBe(false);
    });

    it('resolves a detail route to the parent section plus a detail title', () => {
        const section = resolveSection(
            '/admin/annotations/0b6f8e5a-1c2d-4e3f-8a9b-0c1d2e3f4a5b',
        );
        expect(section.item.href).toBe('/admin/annotations');
        expect(section.title).toBe('批注详情');
        expect(section.isDetail).toBe(true);
    });

    it('falls back to the overview for an unknown path', () => {
        const section = resolveSection('/admin/unknown');
        expect(section.item).toBe(OVERVIEW_NAV_ITEM);
        expect(section.title).toBe('概览详情');
    });
});
