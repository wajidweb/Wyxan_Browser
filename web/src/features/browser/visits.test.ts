import assert from 'node:assert/strict';
import test from 'node:test';
import { isVisitPage, isVisitReceipt, PENDING_VISIT_PREFIX } from './visits.ts';

const receipt = {
  visitId: 'event-1',
  personId: 'mira',
  address: 'harbor.zz',
  arrivedAt: '2026-01-15T10:00:00.000Z',
  method: 'typed',
  outcome: 'shown',
  title: 'Morning at the Harbor',
};

test('visit receipt validation accepts stored events and rejects malformed data', () => {
  assert.equal(isVisitReceipt(receipt), true);
  assert.equal(isVisitReceipt({ ...receipt, method: 'refresh' }), false);
  assert.equal(isVisitReceipt({ ...receipt, arrivedAt: 'yesterday' }), false);
});

test('history page validation checks rows and the optional cursor', () => {
  assert.equal(isVisitPage({ rows: [receipt], nextCursor: 'opaque' }), true);
  assert.equal(isVisitPage({ rows: [{ ...receipt, personId: 4 }] }), false);
  assert.equal(isVisitPage({ rows: [], nextCursor: 4 }), false);
});

test('pending receipt keys are event-scoped', () => {
  assert.equal(`${PENDING_VISIT_PREFIX}${receipt.visitId}`, 'wyxan:pending-visit:event-1');
});
