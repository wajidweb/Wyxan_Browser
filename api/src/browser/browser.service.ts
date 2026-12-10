import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { Collection, Db } from 'mongodb';
import { canonicalAddress } from './address';
import type { SafeNode } from './content';
import { DatabaseService } from '../database/database.service';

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
};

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
}
