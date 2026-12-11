import Link from '@/components/layout/link';

export function SectionHeading({
    eyebrow,
    title,
    action,
}: {
    eyebrow: string;
    title: string;
    action?: { href: string; label: string };
}) {
    return (
        <div className="mb-6 flex items-end justify-between gap-4">
            <div>
                <p className="eyebrow">{eyebrow}</p>
                <h2 className="mt-2 text-[1.35rem] font-semibold tracking-tight text-fg">
                    {title}
                </h2>
            </div>
            {action ? (
                <Link
                    href={action.href}
                    className="link-quiet shrink-0 text-[0.8rem]"
                >
                    {action.label} →
                </Link>
            ) : null}
        </div>
    );
}
