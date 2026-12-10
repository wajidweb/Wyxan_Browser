import assert from 'node:assert/strict';
import test from 'node:test';
import { fixtureVisits } from './visit-fixtures';
import { decodeVisitCursor, encodeVisitCursor } from './visits';

test('visit cursor round-trips the timestamp and tie-breaking identifier', () => {
  const cursor = {
    visitId: 'seed-visit-mira-03',
    arrivedAt: new Date('2026-01-15T10:05:00.000Z'),
  };

  assert.deepEqual(decodeVisitCursor(encodeVisitCursor(cursor)), cursor);
  assert.equal(decodeVisitCursor('not-a-cursor'), null);
});

test('seed has the deterministic 32-visit identity and tie distribution', () => {
  assert.equal(fixtureVisits.length, 32);
  assert.deepEqual(
    Object.fromEntries(
      ['mira', 'jules', 'ren', 'ivo', 'sana'].map((personId) => [
        personId,
        fixtureVisits.filter((visit) => visit.personId === personId).length,
      ]),
    ),
    { mira: 12, jules: 9, ren: 6, ivo: 4, sana: 1 },
  );
  assert.equal(new Set(fixtureVisits.map((visit) => visit._id)).size, 32);
  assert.ok(
    fixtureVisits.every(
      (visit) =>
        visit.arrivedAt >= new Date('2026-01-15T10:00:00.000Z') &&
        visit.arrivedAt <= new Date('2026-01-15T11:00:00.000Z'),
    ),
  );
  assert.equal(
    fixtureVisits.filter(
      (visit) =>
        visit.personId === 'mira' &&
        visit.arrivedAt.toISOString() === '2026-01-15T10:05:00.000Z',
    ).length,
    2,
  );
  const miraByHistoryOrder = fixtureVisits
    .filter((visit) => visit.personId === 'mira')
    .sort(
      (left, right) =>
        right.arrivedAt.getTime() - left.arrivedAt.getTime() ||
        right._id.localeCompare(left._id),
    );
  assert.equal(miraByHistoryOrder[9]?._id, 'seed-visit-mira-03');
  assert.equal(miraByHistoryOrder[10]?._id, 'seed-visit-mira-02');
  assert.equal(
    fixtureVisits.filter((visit) => visit.outcome === 'missing').length,
    1,
  );
});
