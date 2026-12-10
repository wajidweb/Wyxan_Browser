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
