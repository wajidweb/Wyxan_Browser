import assert from 'node:assert/strict';
import test from 'node:test';
import {
  rankSearchDocuments,
  searchTerms,
  SEARCH_RESULT_LIMIT,
} from './search';

test('search terms normalize and deduplicate whole words', () => {
  assert.deepEqual(searchTerms('Tide tidepool TIDE — Café cafe\u0301'), [
    'tide',
    'tidepool',
    'café',
  ]);
  assert.deepEqual(searchTerms('!?...'), []);
});

test('search ranks distinct body-term matches, then title matches, then address', () => {
  const ranked = rankSearchDocuments(
    [
      { address: 'gamma.zz', title: 'Tide', text: 'harbor waves' },
      { address: 'beta.zz', title: 'Tide', text: 'harbor waves' },
      { address: 'alpha.zz', title: 'Quiet', text: 'harbor harbor tide' },
      { address: 'title-only.zz', title: 'Harbor', text: 'a quiet morning' },
    ],
    ['harbor', 'tide'],
  );

  assert.deepEqual(
    ranked.results.map(({ address }) => address),
    ['alpha.zz', 'beta.zz', 'gamma.zz', 'title-only.zz'],
  );
  assert.match(ranked.results[0]?.snippet ?? '', /harbor/i);
  assert.equal(ranked.total, 4);
  assert.equal(ranked.truncated, false);
  assert.equal(
    rankSearchDocuments(
      [{ address: 'kelp.zz', title: 'Kelp', text: 'tidepool' }],
      ['tide'],
    ).total,
    0,
  );
});

test('search caps returned rows and reports the full matching total', () => {
  const documents = Array.from({ length: SEARCH_RESULT_LIMIT + 1 }, (_, index) => ({
    address: `site-${String(index).padStart(3, '0')}.zz`,
    title: `Notebook ${index}`,
    text: 'The harbor tide is calm.',
  }));
  const ranked = rankSearchDocuments(documents, ['harbor']);

  assert.equal(ranked.results.length, SEARCH_RESULT_LIMIT);
  assert.equal(ranked.total, SEARCH_RESULT_LIMIT + 1);
  assert.equal(ranked.truncated, true);
});

test('body snippets use word boundaries around the original matching span', () => {
  const text = `${'before '.repeat(24)}bioluminescence ${'after '.repeat(24)}`;
  const ranked = rankSearchDocuments(
    [{ address: 'archive.zz', title: 'Archive', text }],
    ['bioluminescence'],
  );

  assert.match(ranked.results[0]?.snippet ?? '', /^…before\b/);
  assert.match(ranked.results[0]?.snippet ?? '', /bioluminescence/);
});
