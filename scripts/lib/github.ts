/**
 * Contribution calendar for the home page, read from the GitHub GraphQL API at
 * build time. The token stays in the build environment, so the rendered page
 * carries no credentials and needs no request at runtime.
 */
import type { GitHubActivity } from "@/content/types";

const QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
    repositories(first: 100, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes {
        name
        createdAt
      }
    }
  }
}`;

type CalendarResponse = {
  data?: {
    user?: {
      contributionsCollection?: {
        contributionCalendar?: {
          totalContributions: number;
          weeks: Array<{ contributionDays: Array<{ date: string; contributionCount: number }> }>;
        };
      };
      repositories?: {
        nodes: Array<{ name: string; createdAt: string }>;
      };
    };
  };
};

/** Throws when GitHub rejects the token or has no calendar for the login. */
export async function fetchGitHubActivity(login: string, token: string): Promise<GitHubActivity> {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "hypothesis",
    },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });
  if (!response.ok) {
    const status = response.statusText ? `${response.status} ${response.statusText}` : `${response.status}`;
    throw new Error(`GitHub API responded ${status}`);
  }

  const payload = (await response.json()) as CalendarResponse;
  const user = payload.data?.user;
  const calendar = user?.contributionsCollection?.contributionCalendar;
  if (!calendar) {
    throw new Error(`GitHub returned no contribution calendar for ${login}`);
  }

  const days = calendar.weeks.flatMap((week) =>
    week.contributionDays.map((day) => ({ date: day.date, count: day.contributionCount })),
  );
  const first = days[0]?.date ?? "";
  const last = days[days.length - 1]?.date ?? "";
  const repos = (user?.repositories?.nodes ?? [])
    .map((node) => ({ date: node.createdAt.slice(0, 10), name: node.name }))
    .filter((repo) => repo.date >= first && repo.date <= last);

  return { login, total: calendar.totalContributions, days, repos };
}
