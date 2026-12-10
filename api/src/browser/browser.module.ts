import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { BrowserController } from './browser.controller';
import { BrowserService } from './browser.service';

@Module({
  imports: [DatabaseModule],
  controllers: [BrowserController],
  providers: [BrowserService],
})
export class BrowserModule {}
