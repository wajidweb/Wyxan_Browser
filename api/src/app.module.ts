import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { appConfig } from './config/app.config';
import { HealthModule } from './health/health.module';
import { BrowserModule } from './browser/browser.module';

@Module({
  imports: [
    ConfigModule.forRoot({ load: [appConfig] }),
    HealthModule,
    BrowserModule,
  ],
})
export class AppModule {}
