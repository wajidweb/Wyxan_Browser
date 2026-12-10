import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongoClient, type Db } from 'mongodb';

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly client: MongoClient;
  private readonly db: Db;

  constructor(config: ConfigService) {
    const uri = config.getOrThrow<string>('mongodbUri');
    try {
      this.client = new MongoClient(uri, { serverSelectionTimeoutMS: 5_000 });
    } catch {
      throw new Error('MONGODB_URI is invalid. Check the MongoDB Atlas connection string in api/.env.');
    }
    this.db = this.client.db(config.getOrThrow<string>('mongodbDb'));
  }

  async getDb(): Promise<Db> {
    // Retry connection setup if MongoDB was unavailable on an earlier request.
    await this.client.connect();
    return this.db;
  }

  async ping(): Promise<void> {
    const db = await this.getDb();
    await db.command({ ping: 1 });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.client.close();
  }
}
