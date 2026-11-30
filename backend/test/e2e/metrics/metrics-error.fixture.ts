import { Controller, Get } from '@nestjs/common';

@Controller('__metrics-test')
export class MetricsErrorFixtureController {
  @Get('error')
  throwError(): never {
    throw new Error();
  }
}
