import { siteConfig as site } from '@/content/generated/site';

const LOCALE = site.locale;

function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    return new Intl.DateTimeFormat(LOCALE, {
        timeZone: site.timezone,
        ...options,
    });
}

const longDate = formatter({ year: 'numeric', month: 'long', day: 'numeric' });
const monthDay = formatter({ month: 'long', day: 'numeric' });
const dateTime = formatter({
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
});

/** `2026-12-08` → `2026年12月8日` */
export function formatDate(iso: string): string {
    if (!iso) return '';
    return longDate.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

/** `2026-12-08` → `2026-12-08` (locale independent, used in dense lists) */
export function formatDateISO(iso: string): string {
    return iso.slice(0, 10);
}

/** `2026-12-08` → `12月8日` */
export function formatMonthDay(iso: string): string {
    if (!iso) return '';
    return monthDay.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

/** Used by the dashboard for `created_at` timestamps coming from D1. */
export function formatTimestamp(value: string): string {
    const parsed = new Date(
        value.includes('T') ? value : value.replace(' ', 'T'),
    );
    if (Number.isNaN(parsed.getTime())) return value;
    return dateTime.format(parsed);
}

/** `2026-12-08` → `<time dateTime="2026-12-08">` friendly parts. */
export function dateParts(iso: string): {
    iso: string;
    label: string;
    year: string;
} {
    const value = iso.slice(0, 10);
    return {
        iso: value,
        label: formatDate(value),
        year: value.slice(0, 4),
    };
}

const relative = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

/** "3 分钟前" style output. Only call this on the client to avoid hydration drift. */
export function formatRelativeTime(
    value: string,
    now: number = Date.now(),
): string {
    const parsed = new Date(
        value.includes('T') ? value : value.replace(' ', 'T'),
    );
    if (Number.isNaN(parsed.getTime())) return value;
    const diffSeconds = Math.round((parsed.getTime() - now) / 1000);
    const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
        ['year', 60 * 60 * 24 * 365],
        ['month', 60 * 60 * 24 * 30],
        ['day', 60 * 60 * 24],
        ['hour', 60 * 60],
        ['minute', 60],
        ['second', 1],
    ];
    for (const [unit, seconds] of units) {
        if (Math.abs(diffSeconds) >= seconds || unit === 'second') {
            return relative.format(Math.round(diffSeconds / seconds), unit);
        }
    }
    return value;
}

/** `1234` → `1,234` */
export function formatNumber(value: number): string {
    return new Intl.NumberFormat(LOCALE === 'zh-CN' ? 'zh-CN' : 'en-US').format(
        value,
    );
}

/** Reading time label, handles the <1 minute case. */
export function formatReadingTime(minutes: number): string {
    return `${Math.max(1, Math.round(minutes))} 分钟`;
}
