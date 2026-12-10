import type { Metadata } from "next";

import { PostList } from "@/components/article/post-list";
import { GitHubActivity } from "@/components/portfolio/github-activity";
import { PortfolioHero } from "@/components/portfolio/hero";
import { ProjectCard } from "@/components/portfolio/project-card";
import { SectionHeading } from "@/components/portfolio/section-heading";
import { StackMarquee } from "@/components/portfolio/stack-marquee";
import { getPublishedPosts, portfolio, site } from "@/content";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: site.title,
  description: site.description,
  path: "/",
});

export default function HomePage() {
  const posts = getPublishedPosts().slice(0, 5);

  return (
    <div className="container-page">
      <PortfolioHero />
      <StackMarquee items={portfolio.stack} />

      {portfolio.projects.length > 0 ? (
        <section className="mt-20">
          <SectionHeading eyebrow="Projects" title="项目" />
          <div className="grid gap-4 sm:grid-cols-2">
            {portfolio.projects.map((project) => (
              <ProjectCard key={project.title} project={project} />
            ))}
          </div>
        </section>
      ) : null}

      <GitHubActivity />

      {posts.length > 0 ? (
        <section className="mt-24">
          <SectionHeading
            eyebrow="Writing"
            title="文章"
            action={{ href: "/posts", label: "全部文章" }}
          />
          <PostList posts={posts} />
        </section>
      ) : null}
    </div>
  );
}
