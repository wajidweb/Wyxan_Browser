import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { appConfig } from './config/app.config';
import { HealthModule } from './health/health.module';

@Module({
  imports: [ConfigModule.forRoot({ load: [appConfig] }), HealthModule],
})
export class AppModule {}
