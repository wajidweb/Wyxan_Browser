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

async function seed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const db = await app.get(DatabaseService).getDb();
    const peopleCollection = db.collection<FixtureDocument>('people');
    const sitesCollection = db.collection<FixtureDocument>('sites');

    for (const person of fixturePeople) {
      await insertFixture(peopleCollection, {
        ...person,
        fixtureOwner: FIXTURE_OWNER,
      });
    }

    for (const fixture of fixtureSites) {
      const content = transformAuthoredHtml(fixture.html, fixture.address);
      await insertFixture(sitesCollection, {
        _id: fixture.address,
        authorId: fixture.authorId,
        title: content.title,
        body: content.body,
        text: content.text,
        fixtureOwner: FIXTURE_OWNER,
      });
    }

    console.log(`Seeded ${fixturePeople.length} people and ${fixtureSites.length} sites.`);
  } finally {
    await app.close();
  }
}

void seed().catch((error: unknown) => {
  console.error('Phase 2 seed failed:', error);
  process.exitCode = 1;
});
