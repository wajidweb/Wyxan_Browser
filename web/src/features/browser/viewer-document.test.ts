import assert from 'node:assert/strict';
import test from 'node:test';
import { createViewerDocument } from './viewer-document.ts';

test('viewer document escapes content and creates inert internal link markers', () => {
  const html = createViewerDocument('entry-1', {
    kind: 'site',
    address: 'harbor.zz',
    title: 'Harbor <today>',
    author: { id: 'mira', displayName: 'Mira & Jules' },
    body: [
      { type: 'text', text: '<img src=x>' },
      {
        type: 'link',
        address: 'tidepool.zz',
        children: [{ type: 'text', text: 'Tidepool' }],
      },
    ],
  });

  assert.match(html, /Harbor &lt;today&gt;/);
  assert.match(html, /Mira &amp; Jules/);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /data-address="tidepool\.zz"/);
  assert.doesNotMatch(html, /href=/);
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /<script|https?:\/\//);
});
