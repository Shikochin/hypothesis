'use client';

import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';

const CELL = 11;
const GAP = 3;
const STEP = CELL + GAP;
const LABEL_HEIGHT = 16;
/**
 * Below this the cells stop shrinking and the oldest weeks are clipped from the
 * left, so the chart always ends at the current week. The chart is not a scroll
 * container: dragging it is never required to reach the latest activity.
 */
const MIN_WIDTH = 600;
const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/** Monochrome ramp: empty days use the muted surface, busier days add more ink. */
const LEVEL_OPACITY = [0, 0.22, 0.42, 0.62, 0.85];

type Day = { date: string; count: number };
type Repo = { date: string; name: string };

/** Which cell edge the tooltip hangs from, so it never leaves the column. */
type TooltipAlign = 'start' | 'center' | 'end';

const TOOLTIP_ALIGN: Record<TooltipAlign, string> = {
    start: '',
    center: '-translate-x-1/2',
    end: '-translate-x-full',
};

type Hovered = {
    day: Day;
    repo?: Repo;
    x: number;
    y: number;
    align: TooltipAlign;
};

function weekdayOf(date: string): number {
    return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function groupWeeks(days: Day[]): Day[][] {
    const weeks: Day[][] = [];
    let week: Day[] = [];
    for (const day of days) {
        if (weekdayOf(day.date) === 0 && week.length > 0) {
            weeks.push(week);
            week = [];
        }
        week.push(day);
    }
    if (week.length > 0) weeks.push(week);
    return weeks;
}

/** Quartiles of the active days, so the ramp adapts to how busy the year was. */
function quartiles(days: Day[]): [number, number, number] {
    const counts = days
        .map((day) => day.count)
        .filter((count) => count > 0)
        .sort((a, b) => a - b);
    const at = (position: number) =>
        counts[Math.floor((counts.length - 1) * position)] ?? 0;
    return [at(0.25), at(0.5), at(0.75)];
}

function levelOf(
    count: number,
    [first, second, third]: [number, number, number],
): number {
    if (count === 0) return 0;
    if (count <= first) return 1;
    if (count <= second) return 2;
    if (count <= third) return 3;
    return 4;
}

export function GitHubCalendar({
    days,
    repos,
    login,
    total,
}: {
    days: Day[];
    repos: Repo[];
    login: string;
    total: number;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [hovered, setHovered] = useState<Hovered | null>(null);

    const weeks = groupWeeks(days);
    const levels = quartiles(days);
    const width = weeks.length * STEP - GAP;
    const height = LABEL_HEIGHT + 7 * STEP - GAP;
    const reposByDate = new Map(repos.map((repo) => [repo.date, repo]));

    const labels: Array<{ x: number; text: string }> = [];
    let lastMonth = -1;
    weeks.forEach((week, index) => {
        const first = week[0];
        if (!first) return;
        const month = new Date(`${first.date}T00:00:00Z`).getUTCMonth();
        if (month === lastMonth) return;
        lastMonth = month;
        // A label that would run past the right edge is dropped rather than clipped.
        if (index * STEP + 24 > width) return;
        labels.push({ x: index * STEP, text: MONTHS[month] ?? '' });
    });

    function show(day: Day, element: SVGRectElement) {
        const container = containerRef.current;
        if (!container) return;
        const cell = element.getBoundingClientRect();
        const box = container.getBoundingClientRect();
        const left = cell.left - box.left;
        // Hanging the tooltip off the nearer edge keeps it inside the column, even
        // for the first and last weeks where a centred tooltip would be clipped.
        const align: TooltipAlign =
            left < box.width * 0.3
                ? 'start'
                : cell.right - box.left > box.width * 0.7
                  ? 'end'
                  : 'center';

        setHovered({
            day,
            repo: reposByDate.get(day.date),
            x:
                align === 'start'
                    ? left
                    : align === 'end'
                      ? cell.right - box.left
                      : left + cell.width / 2,
            y: cell.top - box.top,
            align,
        });
    }

    return (
        <div className="mt-8 select-none">
            {/*
        The chart is not scrollable: it shrinks to the column width down to
        MIN_WIDTH and then clips its oldest weeks, so the current week is always
        the right edge. `overflow-x-clip` contains the tooltip without turning
        the chart into something that can be dragged or scrolled.
      */}
            <div ref={containerRef} className="relative overflow-x-clip">
                <div className="flex justify-end overflow-hidden">
                    <svg
                        role="img"
                        aria-label={`${login} 过去一年的贡献热力图，共 ${total} 次贡献`}
                        viewBox={`0 0 ${width} ${height}`}
                        className="block h-auto w-full"
                        style={{ minWidth: MIN_WIDTH }}
                    >
                        {labels.map((label) => (
                            <text
                                key={`${label.text}-${label.x}`}
                                x={label.x}
                                y={0}
                                dominantBaseline="hanging"
                                style={{
                                    fill: 'var(--text-tertiary)',
                                    fontSize: 10,
                                }}
                            >
                                {label.text}
                            </text>
                        ))}

                        <g transform={`translate(0, ${LABEL_HEIGHT})`}>
                            {weeks.map((week, column) =>
                                week.map((day) => {
                                    const level = levelOf(day.count, levels);
                                    const row = weekdayOf(day.date);
                                    const repo = reposByDate.get(day.date);

                                    return (
                                        <g key={day.date}>
                                            <rect
                                                x={column * STEP}
                                                y={row * STEP}
                                                width={CELL}
                                                height={CELL}
                                                rx={3}
                                                style={{
                                                    fill:
                                                        level === 0
                                                            ? 'var(--surface-muted)'
                                                            : 'var(--text-primary)',
                                                    fillOpacity:
                                                        level === 0
                                                            ? 1
                                                            : (LEVEL_OPACITY[
                                                                  level
                                                              ] ?? 1),
                                                }}
                                                onPointerEnter={(event) =>
                                                    show(
                                                        day,
                                                        event.currentTarget,
                                                    )
                                                }
                                                onPointerLeave={() =>
                                                    setHovered(null)
                                                }
                                            />
                                            {repo ? (
                                                <text
                                                    x={column * STEP + CELL / 2}
                                                    y={row * STEP + CELL / 2}
                                                    textAnchor="middle"
                                                    dominantBaseline="central"
                                                    style={{
                                                        fontSize: 9,
                                                        pointerEvents: 'none',
                                                    }}
                                                >
                                                    🆕
                                                </text>
                                            ) : null}
                                        </g>
                                    );
                                }),
                            )}
                        </g>
                    </svg>
                </div>

                {hovered ? (
                    <div
                        role="tooltip"
                        className={cn(
                            'pointer-events-none absolute z-10 -translate-y-full rounded-md border border-line bg-surface px-2 py-1 text-xs whitespace-nowrap text-fg shadow-card-md',
                            TOOLTIP_ALIGN[hovered.align],
                        )}
                        style={{ left: hovered.x, top: hovered.y - 6 }}
                    >
                        <span className="font-medium">{hovered.day.count}</span>{' '}
                        次贡献
                        {hovered.repo ? (
                            <span> · 🆕 {hovered.repo.name}</span>
                        ) : null}
                        <span className="text-fg-subtle">
                            {' '}
                            · {hovered.day.date}
                        </span>
                    </div>
                ) : null}
            </div>

            <div className="mt-3 flex items-center justify-between text-[0.7rem] text-fg-subtle">
                <span>🆕 新仓库</span>
                <span className="inline-flex items-center gap-1.5">
                    少
                    {LEVEL_OPACITY.map((opacity, level) => (
                        <span
                            key={level}
                            className="size-2.5 rounded-[3px]"
                            style={{
                                background:
                                    level === 0
                                        ? 'var(--surface-muted)'
                                        : 'var(--text-primary)',
                                opacity: level === 0 ? 1 : opacity,
                            }}
                        />
                    ))}
                    多
                </span>
            </div>
        </div>
    );
}
