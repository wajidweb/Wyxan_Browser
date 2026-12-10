export type SearchDocument = {
  address: string;
  title: string;
  text: string;
};

export type SearchResult = {
  address: string;
  title: string;
  snippet: string;
};

export const MAX_SEARCH_QUERY_CHARACTERS = 120;
export const MAX_SEARCH_TERMS = 8;
export const SEARCH_RESULT_LIMIT = 50;

type SearchWord = { term: string; start: number; end: number };

function wordsIn(value: string): SearchWord[] {
  const words: SearchWord[] = [];
  for (const match of value.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu)) {
    if (match.index === undefined) continue;
    words.push({
      term: match[0].normalize('NFKC').toLowerCase(),
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return words;
}

export function searchTerms(value: string): string[] {
  return [...new Set(wordsIn(value).map(({ term }) => term))];
}

function snippetAround(text: string, word: SearchWord): string {
  let start = Math.max(0, word.start - 72);
  let end = Math.min(text.length, word.end + 108);
  if (start > 0) {
    const nextWhitespace = text.slice(start, word.start).search(/\s/);
    if (nextWhitespace >= 0) {
      start += nextWhitespace + 1;
    } else {
      const previousWhitespace = [...text.slice(0, start).matchAll(/\s/g)].at(-1);
      start = (previousWhitespace?.index ?? -1) + 1;
    }
  }
  if (end < text.length) {
    const nextWhitespace = text.slice(end).search(/\s/);
    if (nextWhitespace >= 0) end += nextWhitespace;
  }
  const snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${snippet}${end < text.length ? '…' : ''}`;
}

function leadingSnippet(text: string): string {
  const snippet = text.slice(0, 180).replace(/\s+/g, ' ').trim();
  return `${snippet}${text.length > 180 ? '…' : ''}`;
}

export function rankSearchDocuments(
  documents: SearchDocument[],
  terms: string[],
): { results: SearchResult[]; total: number; truncated: boolean } {
  const queryTerms = new Set(terms);
  const ranked: Array<{
    result: SearchResult;
    bodyMatches: number;
    titleMatches: number;
  }> = [];

  for (const document of documents) {
    const bodyWords = wordsIn(document.text);
    const bodyTerms = new Set(bodyWords.map(({ term }) => term));
    const titleTerms = new Set(wordsIn(document.title).map(({ term }) => term));
    const bodyMatches = terms.filter((term) => bodyTerms.has(term)).length;
    const titleMatches = terms.filter((term) => titleTerms.has(term)).length;
    if (bodyMatches === 0 && titleMatches === 0) continue;

    const matchingWord = bodyWords.find(({ term }) => queryTerms.has(term));
    ranked.push({
      result: {
        address: document.address,
        title: document.title,
        snippet: matchingWord
          ? snippetAround(document.text, matchingWord)
          : leadingSnippet(document.text),
      },
      bodyMatches,
      titleMatches,
    });
  }

  ranked.sort(
    (left, right) =>
      right.bodyMatches - left.bodyMatches ||
      right.titleMatches - left.titleMatches ||
      (left.result.address < right.result.address
        ? -1
        : left.result.address > right.result.address
          ? 1
          : 0),
  );

  return {
    results: ranked.slice(0, SEARCH_RESULT_LIMIT).map(({ result }) => result),
    total: ranked.length,
    truncated: ranked.length > SEARCH_RESULT_LIMIT,
  };
}
