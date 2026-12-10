import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { MongoServerError, type Collection } from 'mongodb';
import { BrowserService } from './browser.service';
import type { DatabaseService } from '../database/database.service';
import { fixturePeople } from './fixtures';
import { fixtureVisits } from './visit-fixtures';

type MemoryDocument = {
  _id: string;
  [key: string]: unknown;
};

type MemoryFilter = {
  personId?: string;
  $or?: Array<{
    arrivedAt?: { $lt?: Date };
    _id?: { $lt?: string };
  }>;
};

class MemoryCollection {
  readonly documents = new Map<string, MemoryDocument>();

  async findOne(filter: { _id: string }): Promise<MemoryDocument | null> {
    return this.documents.get(filter._id) ?? null;
  }

  async insertOne(document: MemoryDocument): Promise<void> {
    if (this.documents.has(document._id)) {
      throw new MongoServerError({ code: 11000, errmsg: 'duplicate key' });
    }
    this.documents.set(document._id, document);
  }

  find(filter: MemoryFilter) {
    let records = [...this.documents.values()].filter((document) => {
      if (filter.personId && document.personId !== filter.personId) return false;
      if (!filter.$or) return true;
      return filter.$or.some((clause) => {
        if (clause.arrivedAt?.$lt && document.arrivedAt instanceof Date) {
          return document.arrivedAt < clause.arrivedAt.$lt;
        }
        if (clause._id?.$lt) return document._id < clause._id.$lt;
        return false;
      });
    });

    const cursor = {
      sort: () => {
        records = records.sort((left, right) => {
          const leftDate = left.arrivedAt as Date;
          const rightDate = right.arrivedAt as Date;
          return (
            rightDate.getTime() - leftDate.getTime() ||
            (right._id > left._id ? 1 : right._id < left._id ? -1 : 0)
          );
        });
        return cursor;
      },
      limit: (size: number) => {
        records = records.slice(0, size);
        return cursor;
      },
      toArray: async () => records,
    };
    return cursor;
  }
}

function createService(sites: MemoryDocument[] = []) {
  const collections = new Map<string, MemoryCollection>();
  const getCollection = (name: string) => {
    let collection = collections.get(name);
    if (!collection) {
      collection = new MemoryCollection();
      collections.set(name, collection);
    }
    return collection;
  };
  for (const person of fixturePeople) {
    getCollection('people').documents.set(person._id, { ...person });
  }
  for (const visit of fixtureVisits) {
    getCollection('visits').documents.set(visit._id, visit);
  }
  for (const site of sites) {
    getCollection('sites').documents.set(site._id, site);
  }
  const database = {
    getDb: async () => ({
      collection: <T extends { _id: string }>(name: string) =>
        getCollection(name) as unknown as Collection<T>,
    }),
  };
  return new BrowserService(database as unknown as DatabaseService);
}

test('visit writes acknowledge identical replay and reject a conflicting replay', async () => {
  const service = createService();
  const payload = {
    address: 'harbor.zz',
    arrivedAt: '2026-01-15T10:00:00.000Z',
    method: 'typed',
    outcome: 'shown',
    title: 'Morning at the Harbor',
  };

  assert.deepEqual(
    await service.recordVisit('mira', 'new-test-visit', payload),
    { visitId: 'new-test-visit', inserted: true },
  );
  assert.deepEqual(
    await service.recordVisit('mira', 'new-test-visit', payload),
    { visitId: 'new-test-visit', inserted: false },
  );
  await assert.rejects(
    service.recordVisit('mira', 'new-test-visit', { ...payload, address: 'kelp.zz' }),
    (error: unknown) => error instanceof ConflictException && error.getStatus() === 409,
  );
  await assert.rejects(
    service.recordVisit('unknown', 'another-visit', payload),
    (error: unknown) => error instanceof NotFoundException && error.getStatus() === 404,
  );
  await assert.rejects(
    service.recordVisit('mira', 'invalid-payload', { ...payload, method: 'reload' }),
    (error: unknown) => error instanceof BadRequestException && error.getStatus() === 400,
  );
});

test('history pagination is person-scoped and preserves the timestamp tie order', async () => {
  const service = createService();
  const firstPage = await service.listVisits('mira');
  const secondPage = await service.listVisits('mira', firstPage.nextCursor);
  const julesPage = await service.listVisits('jules');

  assert.equal(firstPage.rows.length, 10);
  assert.equal(secondPage.rows.length, 2);
  assert.equal(firstPage.rows[9]?.visitId, 'seed-visit-mira-03');
  assert.equal(secondPage.rows[0]?.visitId, 'seed-visit-mira-02');
  assert.equal(julesPage.rows.length, 9);
  assert.ok(julesPage.rows.every((row) => row.personId === 'jules'));
  await assert.rejects(
    service.listVisits('mira', 'invalid-cursor'),
    (error: unknown) => error instanceof BadRequestException && error.getStatus() === 400,
  );
  await assert.rejects(
    service.listVisits('unknown'),
    (error: unknown) => error instanceof NotFoundException && error.getStatus() === 404,
  );
});

test('body search returns title-only matches and rejects invalid queries', async () => {
  const service = createService([
    { _id: 'title-only.zz', title: 'Tide Observation', text: 'A quiet morning.' },
    { _id: 'harbor.zz', title: 'Morning at the Harbor', text: 'The tide chart dries by dawn.' },
  ]);
  const response = await service.searchSites('TIDE');

  assert.equal(response.query, 'TIDE');
  assert.deepEqual(
    response.results.map(({ address }) => address),
    ['harbor.zz', 'title-only.zz'],
  );
  assert.match(response.results[0]?.snippet ?? '', /tide/i);
  await assert.rejects(
    service.searchSites('---'),
    (error: unknown) =>
      error instanceof BadRequestException &&
      error.getStatus() === 400 &&
      (() => {
        const response = error.getResponse();
        return (
          typeof response === 'object' &&
          response !== null &&
          'code' in response &&
          response.code === 'INVALID_QUERY'
        );
      })(),
  );
  await assert.rejects(
    service.searchSites('word '.repeat(25)),
    (error: unknown) => error instanceof BadRequestException && error.getStatus() === 400,
  );
  await assert.rejects(
    service.searchSites('one two three four five six seven eight nine'),
    (error: unknown) => error instanceof BadRequestException && error.getStatus() === 400,
  );
});

test('publishing inserts readable sanitized content for browse and body search', async () => {
  const service = createService();
  const published = await service.publishSite({
    address: ' New-Notes.ZZ ',
    authorId: 'mira',
    html: [
      '<title>Moonlit Field Notes</title>',
      '<h1>Notes from the pier</h1>',
      '<p>A moonlit tide carries a bioluminescence survey.</p>',
      '<script>stealData()</script>',
    ].join(''),
  });

  assert.equal(published.address, 'new-notes.zz');
  assert.equal(published.title, 'Moonlit Field Notes');
  assert.deepEqual(published.author, { id: 'mira', displayName: 'Mira' });
  assert.doesNotMatch(JSON.stringify(published.body), /stealData/);

  const browsed = await service.findSite('new-notes.zz');
  assert.deepEqual(browsed, published);
  const search = await service.searchSites('bioluminescence');
  assert.ok(search.results.some((result) => result.address === 'new-notes.zz'));
});

test('only one concurrent publication can claim an address', async () => {
  const service = createService();
  const payload = {
    address: 'one-winner.zz',
    authorId: 'mira',
    html: '<p>A readable page.</p>',
  };
  const claims = await Promise.allSettled([
    service.publishSite(payload),
    service.publishSite(payload),
  ]);
  const succeeded = claims.filter((claim) => claim.status === 'fulfilled');
  const rejected = claims.filter((claim) => claim.status === 'rejected');

  assert.equal(succeeded.length, 1);
  assert.equal(rejected.length, 1);
  const failure = rejected[0];
  assert.ok(failure?.status === 'rejected');
  assert.ok(failure.reason instanceof ConflictException);
  assert.equal(failure.reason.getStatus(), 409);
});

test('publishing cannot replace a site already stored at the address', async () => {
  const existing = {
    _id: 'already-published.zz',
    authorId: 'jules',
    title: 'The original title',
    body: [{ type: 'text', text: 'Original page.' }],
    text: 'Original page.',
  };
  const service = createService([existing]);

  await assert.rejects(
    service.publishSite({
      address: existing._id,
      authorId: 'mira',
      html: '<p>Replacement page.</p>',
    }),
    (error: unknown) =>
      error instanceof ConflictException &&
      error.getStatus() === 409 &&
      JSON.stringify(error.getResponse()).includes('ADDRESS_TAKEN'),
  );
  assert.deepEqual(await service.findSite(existing._id), {
    address: existing._id,
    title: existing.title,
    author: { id: 'jules', displayName: 'Jules' },
    body: existing.body,
  });
});

test('publishing rejects unknown authors, empty readable bodies, and invalid fields', async () => {
  const service = createService();

  await assert.rejects(
    service.publishSite({
      address: 'unknown-author.zz',
      authorId: 'nobody',
      html: '<p>Readable prose.</p>',
    }),
    (error: unknown) =>
      error instanceof BadRequestException &&
      error.getStatus() === 400 &&
      JSON.stringify(error.getResponse()).includes('AUTHOR_NOT_FOUND'),
  );
  await assert.rejects(
    service.publishSite({
      address: 'empty-body.zz',
      authorId: 'mira',
      html: '<title>A title is not body text</title><script>hidden</script>',
    }),
    (error: unknown) =>
      error instanceof BadRequestException &&
      error.getStatus() === 400 &&
      JSON.stringify(error.getResponse()).includes('EMPTY_BODY'),
  );
  await assert.rejects(
    service.publishSite({ address: 'https://invalid.zz', authorId: 'mira', html: '<p>Text</p>' }),
    (error: unknown) => error instanceof BadRequestException && error.getStatus() === 400,
  );
});
