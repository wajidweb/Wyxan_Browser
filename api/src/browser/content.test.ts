import assert from 'node:assert/strict';
import test from 'node:test';
import { PayloadTooLargeException } from '@nestjs/common';
import { canonicalAddress } from './address';
import { transformAuthoredHtml } from './content';
import { fixtureSites } from './fixtures';

test('canonical addresses accept fictional domains and reject URL syntax', () => {
  assert.equal(canonicalAddress(' TidePool.ZZ '), 'tidepool.zz');
  assert.equal(canonicalAddress('storm-signal.zz'), 'storm-signal.zz');
  assert.equal(canonicalAddress('https://tidepool.zz'), null);
  assert.equal(canonicalAddress('tidepool.zz/path'), null);
  assert.equal(canonicalAddress('bad..zz'), null);
});

test('HTML transform keeps prose and valid fictional links only', () => {
  const page = transformAuthoredHtml(
    `<title>  Tide Pool </title>
      <h1>Pool notes</h1>
      <p>Clear &amp; quiet <strong>water</strong>.
        <a href="Kelp.ZZ" onclick="alert(1)">kelp</a>
        <a href="https://outside.example">outside</a>
      </p>
      <script>runThis()</script>
      <img src="https://outside.example/tracker">`,
    'tidepool.zz',
  );

  assert.equal(page.title, 'Tide Pool');
  assert.match(page.text, /Clear & quiet water\./);
  assert.match(page.text, /kelp/);
  assert.match(page.text, /outside/);
  assert.doesNotMatch(page.text, /runThis|tracker/);
  const links = page.body.flatMap(function findLinks(node): unknown[] {
    if (node.type === 'link') return [node, ...node.children.flatMap(findLinks)];
    if (node.type === 'element') return node.children.flatMap(findLinks);
    return [];
  });
  assert.deepEqual(links, [
    { type: 'link', address: 'kelp.zz', children: [{ type: 'text', text: 'kelp' }] },
  ]);
});

test('HTML transform rejects oversized and deeply nested documents', () => {
  assert.throws(
    () => transformAuthoredHtml(`<p>${'x'.repeat(65 * 1024)}</p>`, 'a.zz'),
    (error: unknown) =>
      error instanceof PayloadTooLargeException &&
      error.getStatus() === 413 &&
      error.message.includes('64 KiB'),
  );
  assert.throws(
    () =>
      transformAuthoredHtml(
        `${'<div>'.repeat(34)}nested${'</div>'.repeat(34)}`,
        'a.zz',
      ),
    /too complex/,
  );
});

test('all seed pages transform and keep only fictional link targets', () => {
  for (const fixture of fixtureSites) {
    const page = transformAuthoredHtml(fixture.html, fixture.address);
    assert.ok(page.text.length > 100, `${fixture.address} should have readable prose`);
    assert.ok(page.title.length > 0, `${fixture.address} should have a title`);
  }
});
