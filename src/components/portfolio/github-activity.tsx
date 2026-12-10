import { GitHubCalendar } from "@/components/portfolio/github-calendar";
import { SectionHeading } from "@/components/portfolio/section-heading";
import { github, site } from "@/content";

function summarise(days: Array<{ count: number }>) {
  let longest = 0;
  let streak = 0;
  let active = 0;
  let busiest = 0;
  for (const day of days) {
    if (day.count === 0) {
      streak = 0;
      continue;
    }
    active += 1;
    streak += 1;
    longest = Math.max(longest, streak);
    busiest = Math.max(busiest, day.count);
  }
  return { longest, active, busiest };
}

/**
 * Contribution calendar and headline numbers for the GitHub profile in
 * `site.author.socials.github`. Rendered from the build-time snapshot, so the
 * section disappears when no token was available during the build.
 */
export function GitHubActivity() {
  const profile = site.author.socials.github;
  if (!github || !profile || github.days.length === 0) return null;

  const stats = summarise(github.days);
  const items = [
    { label: "最长连续", value: `${stats.longest} 天` },
    { label: "活跃天数", value: `${stats.active}` },
    { label: "单日最多", value: `${stats.busiest}` },
    { label: "总贡献", value: `${github.total}` },
  ];

  return (
    <section className="mt-24">
      <SectionHeading eyebrow="GitHub" title="活跃度" action={{ href: profile, label: "View Profile" }} />

      <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-xs text-fg-subtle">{item.label}</dt>
            <dd className="mt-2 text-2xl font-semibold tracking-tight text-fg">{item.value}</dd>
          </div>
        ))}
      </dl>

      <GitHubCalendar days={github.days} repos={github.repos} login={github.login} total={github.total} />
    </section>
  );
}
