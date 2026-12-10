import searchIndexJson from "@/content/generated/search-index.json";
import type { SearchIndex } from "@/content/types";

/**
 * Build-time generated search index. Imported only by the search route so the
 * rest of the site never pays for it in the client bundle.
 */
export const searchIndex = searchIndexJson as SearchIndex;

export function getSearchIndex(): SearchIndex {
  return searchIndex;
}
