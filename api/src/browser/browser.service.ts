import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import {
  MongoServerError,
  type Collection,
  type Db,
  type Filter,
} from 'mongodb';
import { canonicalAddress } from './address';
import { transformAuthoredHtml, type SafeNode } from './content';
import { DatabaseService } from '../database/database.service';
import {
  VISIT_METHODS,
  decodeVisitCursor,
  encodeVisitCursor,
  isVisitId,
  type VisitMethod,
  type VisitOutcome,
} from './visits';
import {
  MAX_SEARCH_QUERY_CHARACTERS,
  MAX_SEARCH_TERMS,
  rankSearchDocuments,
  searchTerms,
  type SearchDocument,
} from './search';

type StoredPerson = {
  _id: string;
  displayName: string;
};

type StoredSite = {
  _id: string;
  authorId: string;
  title: string;
  body: SafeNode[];
  text: string;
  createdAt?: Date;
};

type StoredVisit = {
  _id: string;
  personId: string;
  address: string;
  arrivedAt: Date;
  method: VisitMethod;
  outcome: VisitOutcome;
  title?: string;
  fixtureOwner?: string;
};

type VisitPayload = {
  address: string;
  arrivedAt: Date;
  method: VisitMethod;
  outcome: VisitOutcome;
  title?: string;
};

const HISTORY_PAGE_SIZE = 10;

@Injectable()
export class BrowserService {
  constructor(private readonly database: DatabaseService) {}

  private async collection<T extends { _id: string }>(
    name: string,
  ): Promise<Collection<T>> {
    const db: Db = await this.database.getDb();
    return db.collection<T>(name);
  }

  async listPeople(): Promise<Array<{ id: string; displayName: string }>> {
    const collection = await this.collection<StoredPerson>('people');
    const people = await collection
      .find({}, { projection: { displayName: 1 } })
      .sort({ displayName: 1, _id: 1 })
      .toArray();

    return people.map(({ _id, displayName }) => ({ id: _id, displayName }));
  }

  async findSite(rawAddress: string) {
    const address = canonicalAddress(rawAddress);
    if (!address) {
      throw new BadRequestException({
        code: 'INVALID_ADDRESS',
        message: 'Enter a valid fictional address.',
      });
    }

    const site = await (await this.collection<StoredSite>('sites')).findOne(
      { _id: address },
      { projection: { authorId: 1, title: 1, body: 1 } },
    );
    if (!site) {
      throw new NotFoundException({
        code: 'SITE_NOT_FOUND',
        message: `No site is published at ${address}.`,
      });
    }

    const author = await (await this.collection<StoredPerson>('people')).findOne(
      { _id: site.authorId },
      { projection: { displayName: 1 } },
    );
    if (!author) {
      throw new InternalServerErrorException({
        code: 'SITE_AUTHOR_MISSING',
        message: 'The published site has no matching author.',
      });
    }

    return {
      address: site._id,
      title: site.title,
      author: { id: author._id, displayName: author.displayName },
      body: site.body,
    };
  }

  async publishSite(rawPayload: unknown) {
    if (
      typeof rawPayload !== 'object' ||
      rawPayload === null ||
      Array.isArray(rawPayload)
    ) {
      throw new BadRequestException({
        code: 'INVALID_SITE',
        message: 'The publication must be an object.',
      });
    }

    const payload = rawPayload as Record<string, unknown>;
    const address =
      typeof payload.address === 'string'
        ? canonicalAddress(payload.address)
        : null;
    const authorId =
      typeof payload.authorId === 'string' &&
      /^[a-z0-9][a-z0-9-]{0,63}$/.test(payload.authorId)
        ? payload.authorId
        : null;
    const html = typeof payload.html === 'string' ? payload.html : null;
    if (!address || !authorId || html === null) {
      throw new BadRequestException({
        code: 'INVALID_SITE',
        message: 'Provide a valid fictional address, author, and HTML document.',
      });
    }

    const content = transformAuthoredHtml(html, address);
    if (content.text.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_BODY',
        message: 'The published page must contain readable body text.',
      });
    }

    const people = await this.collection<StoredPerson>('people');
    const author = await people.findOne(
      { _id: authorId },
      { projection: { displayName: 1 } },
    );
    if (!author) {
      throw new BadRequestException({
        code: 'AUTHOR_NOT_FOUND',
        message: 'Choose an author from the reader list.',
      });
    }

    const site: StoredSite = {
      _id: address,
      authorId,
      title: content.title,
      body: content.body,
      text: content.text,
      createdAt: new Date(),
    };
    const sites = await this.collection<StoredSite>('sites');
    try {
      await sites.insertOne(site);
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) {
        throw error;
      }
      throw new ConflictException({
        code: 'ADDRESS_TAKEN',
        message: `${address} is already published. Choose a different address.`,
      });
    }

    return {
      address,
      title: content.title,
      author: { id: author._id, displayName: author.displayName },
      body: content.body,
    };
  }

  async searchSites(rawQuery: unknown) {
    if (typeof rawQuery !== 'string') {
      throw new BadRequestException({
        code: 'INVALID_QUERY',
        message: 'Enter a search query containing one to eight distinct words.',
      });
    }

    const terms = searchTerms(rawQuery);
    if (
      Array.from(rawQuery).length > MAX_SEARCH_QUERY_CHARACTERS ||
      terms.length === 0 ||
      terms.length > MAX_SEARCH_TERMS
    ) {
      throw new BadRequestException({
        code: 'INVALID_QUERY',
        message: 'Use one to eight distinct words in a query of at most 120 characters.',
      });
    }

    const sites = await this.collection<{
      _id: string;
      title: string;
      text: string;
    }>('sites');
    const documents = await sites
      .find({}, { projection: { title: 1, text: 1 } })
      .toArray();
    const ranked = rankSearchDocuments(
      documents.map((site): SearchDocument => ({
        address: site._id,
        title: site.title,
        text: site.text,
      })),
      terms,
    );

    return { query: rawQuery, ...ranked };
  }

  async recordVisit(
    personId: string,
    visitId: string,
    rawPayload: unknown,
  ): Promise<{ visitId: string; inserted: boolean }> {
    if (!isVisitId(visitId)) {
      throw new BadRequestException({
        code: 'INVALID_VISIT_ID',
        message: 'The visit identifier is invalid.',
      });
    }

    const payload = this.parseVisitPayload(rawPayload);
    const people = await this.collection<StoredPerson>('people');
    const person = await people.findOne({ _id: personId }, { projection: { _id: 1 } });
    if (!person) {
      throw new NotFoundException({
        code: 'PERSON_NOT_FOUND',
        message: 'The selected reader does not exist.',
      });
    }

    const document: StoredVisit = {
      _id: visitId,
      personId,
      address: payload.address,
      arrivedAt: payload.arrivedAt,
      method: payload.method,
      outcome: payload.outcome,
      ...(payload.title ? { title: payload.title } : {}),
    };
    const visits = await this.collection<StoredVisit>('visits');

    try {
      await visits.insertOne(document);
      return { visitId, inserted: true };
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) {
        throw error;
      }

      const existing = await visits.findOne({ _id: visitId });
      if (!existing) throw error;
      if (!this.sameVisit(existing, document)) {
        throw new ConflictException({
          code: 'VISIT_ID_CONFLICT',
          message: 'This visit identifier is already used for different data.',
        });
      }
      return { visitId, inserted: false };
    }
  }

  async listVisits(
    personId: string,
    rawCursor?: string,
  ): Promise<{
    rows: Array<{
      visitId: string;
      personId: string;
      address: string;
      arrivedAt: string;
      method: VisitMethod;
      outcome: VisitOutcome;
      title?: string;
    }>;
    nextCursor?: string;
  }> {
    const people = await this.collection<StoredPerson>('people');
    const person = await people.findOne({ _id: personId }, { projection: { _id: 1 } });
    if (!person) {
      throw new NotFoundException({
        code: 'PERSON_NOT_FOUND',
        message: 'The selected reader does not exist.',
      });
    }

    let cursor: ReturnType<typeof decodeVisitCursor> = null;
    if (rawCursor !== undefined) {
      cursor = decodeVisitCursor(rawCursor);
      if (!cursor) {
        throw new BadRequestException({
          code: 'INVALID_CURSOR',
          message: 'The history cursor is invalid.',
        });
      }
    }

    const filter: Filter<StoredVisit> = { personId };
    if (cursor) {
      filter.$or = [
        { arrivedAt: { $lt: cursor.arrivedAt } },
        { arrivedAt: cursor.arrivedAt, _id: { $lt: cursor.visitId } },
      ];
    }

    const visits = await this.collection<StoredVisit>('visits');
    const found = await visits
      .find(filter, {
        projection: {
          personId: 1,
          address: 1,
          arrivedAt: 1,
          method: 1,
          outcome: 1,
          title: 1,
        },
      })
      .sort({ arrivedAt: -1, _id: -1 })
      .limit(HISTORY_PAGE_SIZE + 1)
      .toArray();
    const hasMore = found.length > HISTORY_PAGE_SIZE;
    const page = hasMore ? found.slice(0, HISTORY_PAGE_SIZE) : found;
    const last = page.at(-1);

    return {
      rows: page.map((visit) => ({
        visitId: visit._id,
        personId: visit.personId,
        address: visit.address,
        arrivedAt: visit.arrivedAt.toISOString(),
        method: visit.method,
        outcome: visit.outcome,
        ...(visit.title ? { title: visit.title } : {}),
      })),
      ...(hasMore && last
        ? {
            nextCursor: encodeVisitCursor({
              visitId: last._id,
              arrivedAt: last.arrivedAt,
            }),
          }
        : {}),
    };
  }

  private parseVisitPayload(value: unknown): VisitPayload {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new BadRequestException({
        code: 'INVALID_VISIT',
        message: 'The visit event must be an object.',
      });
    }

    const payload = value as Record<string, unknown>;
    const address =
      typeof payload.address === 'string'
        ? canonicalAddress(payload.address)
        : null;
    const arrivedAt =
      typeof payload.arrivedAt === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(payload.arrivedAt)
        ? new Date(payload.arrivedAt)
        : null;
    const method =
      typeof payload.method === 'string' &&
      VISIT_METHODS.includes(payload.method as VisitMethod)
        ? payload.method as VisitMethod
        : null;
    const outcome =
      payload.outcome === 'shown' || payload.outcome === 'missing'
        ? payload.outcome
        : null;
    const title =
      payload.title === undefined
        ? undefined
        : typeof payload.title === 'string' &&
            payload.title.length <= 120 &&
            payload.title.trim().length > 0
          ? payload.title.trim()
          : null;

    if (
      !address ||
      !arrivedAt ||
      Number.isNaN(arrivedAt.getTime()) ||
      arrivedAt.toISOString() !== payload.arrivedAt ||
      !method ||
      !outcome ||
      title === null
    ) {
      throw new BadRequestException({
        code: 'INVALID_VISIT',
        message: 'The visit event has invalid fields.',
      });
    }

    return { address, arrivedAt, method, outcome, ...(title ? { title } : {}) };
  }

  private sameVisit(existing: StoredVisit, incoming: StoredVisit): boolean {
    return (
      existing.personId === incoming.personId &&
      existing.address === incoming.address &&
      existing.arrivedAt.getTime() === incoming.arrivedAt.getTime() &&
      existing.method === incoming.method &&
      existing.outcome === incoming.outcome &&
      (existing.title ?? null) === (incoming.title ?? null)
    );
  }
}
