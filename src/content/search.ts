/**
 * Build-time generated search index, typed once.
 *
 * The search dialog imports it, so the index ships in the shared client bundle
 * with the dock rather than behind a route of its own.
 */
import searchIndexJson from '@/content/generated/search-index.json';
import type { SearchIndex } from '@/content/types';

export const searchIndex = searchIndexJson as SearchIndex;
