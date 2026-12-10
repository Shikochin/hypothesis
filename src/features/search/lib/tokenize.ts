import type { SearchIndexEntry } from "@/content/types";

/**
 * Chinese-aware tokenizer for the build-time search index.
 *
 * Latin text is split on non-alphanumeric characters. CJK runs are expanded into
 * overlapping bigrams (`批注系统` → `批注`, `注系`, `系统`) plus single characters,
 * which matches how Chinese readers type partial queries without a word segmenter.
 */

const CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff]+/gu;
const LATIN_WORD = /[a-z0-9][a-z0-9+#._-]*/g;

export function normalize(input: string): string {
  return input.toLowerCase().replace(/\s+/g, " ").trim();
}

export function tokenize(input: string): string[] {
  const text = normalize(input);
  const tokens = new Set<string>();

  for (const match of text.matchAll(LATIN_WORD)) {
    if (match[0].length >= 1) tokens.add(match[0]);
  }

  for (const match of text.matchAll(CJK_RUN)) {
    const run = match[0];
    for (let index = 0; index < run.length; index += 1) {
      const char = run[index];
      if (char) tokens.add(char);
      const bigram = run.slice(index, index + 2);
      if (bigram.length === 2) tokens.add(bigram);
    }
  }

  return [...tokens];
}

/**
 * Query-side tokenizer. Unlike {@link tokenize} it does not emit single CJK
 * characters for multi-character runs, so a query like `不存在的词` cannot match
 * every document that happens to contain the very common character `的`.
 */
export function tokenizeQuery(input: string): string[] {
  const text = normalize(input);
  const tokens = new Set<string>();

  for (const match of text.matchAll(LATIN_WORD)) tokens.add(match[0]);

  for (const match of text.matchAll(CJK_RUN)) {
    const run = match[0];
    if (run.length === 1) {
      tokens.add(run);
      continue;
    }
    for (let index = 0; index < run.length - 1; index += 1) {
      tokens.add(run.slice(index, index + 2));
    }
  }

  return [...tokens];
}

export type SearchableEntry = {
  entry: SearchIndexEntry;
  titleTokens: Set<string>;
  metaTokens: Set<string>;
  bodyTokens: Set<string>;
  normalizedText: string;
};

/** Pre-tokenizes the index once; cheap for a personal blog (~10–100 posts). */
export function prepareEntries(entries: SearchIndexEntry[]): SearchableEntry[] {
  return entries.map((entry) => {
    const text = normalize(
      [entry.title, entry.description, entry.excerpt, entry.headings.join(" "), entry.text].join(" "),
    );
    return {
      entry,
      titleTokens: new Set(tokenize(entry.title)),
      metaTokens: new Set(
        tokenize(
          [entry.description, entry.excerpt, ...entry.tags, ...entry.categories, ...entry.headings].join(" "),
        ),
      ),
      bodyTokens: new Set(tokenize(text)),
      normalizedText: text,
    };
  });
}

export type SearchResult = {
  entry: SearchIndexEntry;
  score: number;
  /** Best body snippet containing a match, for the result list. */
  snippet: string;
};

function snippetFor(entry: SearchIndexEntry, terms: string[]): string {
  const haystack = entry.excerpt || entry.description;
  const lower = haystack.toLowerCase();
  const hit = terms.find((term) => term.length > 1 && lower.includes(term));
  if (!hit) return haystack;
  const at = Math.max(0, lower.indexOf(hit) - 24);
  const slice = haystack.slice(at, at + 110);
  return `${at > 0 ? "…" : ""}${slice}${at + 110 < haystack.length ? "…" : ""}`;
}

/**
 * Rank entries. A result must contain at least one query token; results matching
 * every token are pushed to the top so "批注 系统" is not diluted by unrelated hits.
 */
export function search(prepared: SearchableEntry[], query: string, limit = 20): SearchResult[] {
  const raw = query.trim();
  if (raw.length === 0) return [];

  const terms = tokenizeQuery(raw);
  if (terms.length === 0) return [];

  const meaningful = terms.filter((term) => term.length > 1 || /[\u3400-\u9fff]/.test(term));
  if (meaningful.length === 0) return [];

  const scored: Array<SearchResult & { matched: number }> = [];

  for (const item of prepared) {
    let score = 0;
    let matched = 0;

    for (const term of meaningful) {
      let hit = false;
      if (item.titleTokens.has(term)) {
        score += 8;
        hit = true;
      }
      if (item.metaTokens.has(term)) {
        score += 3;
        hit = true;
      }
      if (item.bodyTokens.has(term)) {
        score += 1;
        hit = true;
      }
      if (hit) matched += 1;
    }

    if (matched === 0) continue;

    // Reward coverage of the whole query, and exact title/description hits.
    score += matched * 2;
    if (item.normalizedText.includes(normalize(raw))) score += 12;

    scored.push({
      entry: item.entry,
      score,
      matched,
      snippet: snippetFor(item.entry, meaningful),
    });
  }

  scored.sort((a, b) => b.matched - a.matched || b.score - a.score || b.entry.date.localeCompare(a.entry.date));

  return scored.slice(0, limit).map(({ entry, score, snippet }) => ({ entry, score, snippet }));
}

/** Splits text into alternating plain / highlighted segments for rendering. */
export function highlightSegments(text: string, query: string): Array<{ text: string; hit: boolean }> {
  const terms = tokenizeQuery(query)
    .filter((term) => term.length > 1 || /[\u3400-\u9fff]/.test(term))
    .sort((a, b) => b.length - a.length);
  if (terms.length === 0) return [{ text, hit: false }];

  const lower = text.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    let from = 0;
    while (from < lower.length) {
      const at = lower.indexOf(term, from);
      if (at === -1) break;
      ranges.push([at, at + term.length]);
      from = at + term.length;
    }
  }
  if (ranges.length === 0) return [{ text, hit: false }];

  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);
  }

  const segments: Array<{ text: string; hit: boolean }> = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start), hit: false });
    segments.push({ text: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), hit: false });
  return segments;
}
