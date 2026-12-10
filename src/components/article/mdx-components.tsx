import type { MDXComponents } from "mdx/types";
import type { ComponentProps } from "react";

import { Callout } from "@/components/article/callout";
import { Figure } from "@/components/article/figure";

function MdxLink({ href = "", children, ...props }: ComponentProps<"a">) {
  const isExternal = /^https?:\/\//.test(href);
  return (
    <a
      href={href}
      {...(isExternal ? { target: "_blank", rel: "noreferrer noopener" } : {})}
      {...props}
    >
      {children}
    </a>
  );
}

function MdxImage({ src, alt = "", title }: ComponentProps<"img">) {
  if (typeof src !== "string" || src.length === 0) return null;
  const caption = title ?? alt;
  return (
    <figure className="article-figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} title={title} loading="lazy" decoding="async" data-annotation-ignore="" />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}

function MdxTable({ children }: ComponentProps<"table">) {
  return (
    <div className="article-table-wrap">
      <table>{children}</table>
    </div>
  );
}

/**
 * Markdown element overrides for article bodies. Everything here renders on the
 * server; interactive article components are imported explicitly by the MDX
 * file itself, so the MDX graph stays explicit and tree-shakeable.
 */
export const mdxComponents: MDXComponents = {
  Callout,
  Figure,
  a: MdxLink,
  img: MdxImage,
  table: MdxTable,
};
