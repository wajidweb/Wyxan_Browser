import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { BrowserService } from './browser.service';

type ResponseStatus = { status(code: number): ResponseStatus };

@Controller()
export class BrowserController {
  constructor(private readonly browser: BrowserService) {}

  @Get('people')
  @Header('Cache-Control', 'no-store')
  listPeople() {
    return this.browser.listPeople();
  }

  @Get('sites/:address')
  @Header('Cache-Control', 'no-store')
  findSite(@Param('address') address: string) {
    return this.browser.findSite(address);
  }

  @Get('search')
  @Header('Cache-Control', 'no-store')
  searchSites(@Query('q') query: unknown) {
    return this.browser.searchSites(query);
  }

  @Post('sites')
  publishSite(@Body() body: unknown) {
    return this.browser.publishSite(body);
  }

  @Put('people/:personId/visits/:visitId')
  @HttpCode(200)
  async recordVisit(
    @Param('personId') personId: string,
    @Param('visitId') visitId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: ResponseStatus,
  ) {
    const result = await this.browser.recordVisit(personId, visitId, body);
    if (result.inserted) response.status(201);
    return result;
  }

  @Get('people/:personId/visits')
  @Header('Cache-Control', 'no-store')
  listVisits(
    @Param('personId') personId: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.browser.listVisits(personId, cursor);
  }
}
