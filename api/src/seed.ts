import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { Collection } from 'mongodb';
import { AppModule } from './app.module';
import { DatabaseService } from './database/database.service';
import { transformAuthoredHtml } from './browser/content';
import {
  FIXTURE_OWNER,
  fixturePeople,
  fixtureSites,
} from './browser/fixtures';
import { fixtureVisits } from './browser/visit-fixtures';

type FixtureDocument = {
  _id: string;
  fixtureOwner: string;
  [key: string]: unknown;
};

async function insertFixture(
  collection: Collection<FixtureDocument>,
  document: FixtureDocument,
): Promise<void> {
  try {
    await collection.updateOne(
      { _id: document._id, fixtureOwner: FIXTURE_OWNER },
      { $setOnInsert: document },
      { upsert: true },
    );
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      throw new Error(
        `Cannot seed "${document._id}": that key is already owned by another record.`,
        { cause: error },
      );
    }
    throw error;
  }
}

async function assertFixtureOwnership(
  collection: Collection<FixtureDocument>,
  documents: FixtureDocument[],
  label: string,
): Promise<void> {
  const keys = documents.map(({ _id }) => _id);
  const existing = await collection
    .find(
      { _id: { $in: keys } },
      { projection: { _id: 1, fixtureOwner: 1 } },
    )
    .toArray();
  const collisions = existing
    .filter((document) => document.fixtureOwner !== FIXTURE_OWNER)
    .map(({ _id }) => _id);

  if (collisions.length > 0) {
    throw new Error(
      `Seed stopped before writing: ${label} keys are owned by other records (${collisions.join(', ')}).`,
    );
  }
}

async function seed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const db = await app.get(DatabaseService).getDb();
    const peopleCollection = db.collection<FixtureDocument>('people');
    const sitesCollection = db.collection<FixtureDocument>('sites');
    const visitsCollection = db.collection<FixtureDocument>('visits');
    const people = fixturePeople.map((person) => ({
      ...person,
      fixtureOwner: FIXTURE_OWNER,
    }));
    const sites = fixtureSites.map((fixture) => {
      const content = transformAuthoredHtml(fixture.html, fixture.address);
      return {
        _id: fixture.address,
        authorId: fixture.authorId,
        title: content.title,
        body: content.body,
        text: content.text,
        fixtureOwner: FIXTURE_OWNER,
      };
    });
    const visits = fixtureVisits.map((visit) => ({
      ...visit,
      fixtureOwner: FIXTURE_OWNER,
    }));

    await assertFixtureOwnership(peopleCollection, people, 'people');
    await assertFixtureOwnership(sitesCollection, sites, 'sites');
    await assertFixtureOwnership(visitsCollection, visits, 'visits');
    await visitsCollection.createIndex(
      { personId: 1, arrivedAt: -1, _id: -1 },
      { name: 'person_visits_timeline' },
    );

    for (const person of people) await insertFixture(peopleCollection, person);
    for (const site of sites) await insertFixture(sitesCollection, site);
    for (const visit of visits) await insertFixture(visitsCollection, visit);

    console.log(
      `Seeded ${people.length} people, ${sites.length} sites, and ${visits.length} visits.`,
    );
  } finally {
    await app.close();
  }
}

void seed().catch((error: unknown) => {
  console.error('Fixture seed failed:', error);
  process.exitCode = 1;
});
