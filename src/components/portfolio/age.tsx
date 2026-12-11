'use client';

const utc8 = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** Whole years since `birthday` (YYYY-MM-DD), counted on the UTC+8 calendar. */
function ageInUtc8(birthday: string, now: Date = new Date()): number {
    const parts = utc8.formatToParts(now);
    const part = (type: string) =>
        Number(parts.find((entry) => entry.type === type)?.value);
    const [year, month, day] = birthday.split('-').map(Number) as [
        number,
        number,
        number,
    ];

    const age = part('year') - year;
    return part('month') < month ||
        (part('month') === month && part('day') < day)
        ? age - 1
        : age;
}

/**
 * Rendered on the client so the age stays correct between deployments; the
 * server value is only a fallback for the prerendered HTML.
 */
export function Age({ birthday }: { birthday: string }) {
    return <span suppressHydrationWarning>{ageInUtc8(birthday)}</span>;
}
