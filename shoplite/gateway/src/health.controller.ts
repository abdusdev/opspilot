import { Controller, Get } from '@nestjs/common';
import { runHealthChecks } from './common/health';

@Controller('health')
export class HealthController {
  @Get()
  health() {
    return runHealthChecks({});
  }
}
