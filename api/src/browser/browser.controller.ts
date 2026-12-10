import { Controller, Get, Header, Param } from '@nestjs/common';
import { BrowserService } from './browser.service';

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
}
