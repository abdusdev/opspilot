import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  MessageEvent,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  Sse,
  UseGuards,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { collectDefaultMetrics, register } from 'prom-client';
import { DashboardGuard } from './auth';
import { AskDto, CreateIncidentDto, EvidenceDto, FindingsDto, ProposalDto, RejectDto, ResultDto, StepDto } from './dto';
import { IncidentsService } from './incidents.service';

collectDefaultMetrics();

/** Calls from the dashboard. */
@Controller('api')
@UseGuards(DashboardGuard)
export class DashboardController {
  constructor(private readonly incidents: IncidentsService) {}

  @Get('incidents')
  list() {
    return this.incidents.list();
  }

  @Get('incidents/:id')
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.incidents.detail(id);
  }

  @Sse('incidents/:id/stream')
  stream(@Param('id', ParseIntPipe) id: number, @Headers('last-event-id') lastId?: string): Observable<MessageEvent> {
    return this.incidents.stream(id, Number(lastId) || 0);
  }

  @Post('ask')
  @HttpCode(202)
  ask(@Body() body: AskDto) {
    return this.incidents.ask(body.question);
  }

  @Post('incidents/:id/approve')
  @HttpCode(202)
  approve(@Param('id', ParseIntPipe) id: number, @Req() request: { user: string }) {
    return this.incidents.decide(id, 'approved', request.user, null);
  }

  @Post('incidents/:id/reject')
  @HttpCode(202)
  reject(@Param('id', ParseIntPipe) id: number, @Req() request: { user: string }, @Body() body: RejectDto) {
    return this.incidents.decide(id, 'rejected', request.user, body.reason);
  }
}

/** Calls from the Python AI. They have no sign-in: the port must not be reachable from outside. */
@Controller('internal/incidents')
export class InternalController {
  constructor(private readonly incidents: IncidentsService) {}

  @Post()
  create(@Body() body: CreateIncidentDto) {
    return this.incidents.create(body);
  }

  @Post(':id/steps')
  addStep(@Param('id', ParseIntPipe) id: number, @Body() body: StepDto) {
    return this.incidents.addStep(id, body);
  }

  @Post(':id/evidence')
  addEvidence(@Param('id', ParseIntPipe) id: number, @Body() body: EvidenceDto) {
    return this.incidents.addEvidence(id, body);
  }

  @Put(':id/findings')
  saveFindings(@Param('id', ParseIntPipe) id: number, @Body() body: FindingsDto) {
    return this.incidents.saveFindings(id, body);
  }

  @Put(':id/proposal')
  propose(@Param('id', ParseIntPipe) id: number, @Body() body: ProposalDto) {
    return this.incidents.propose(id, body);
  }

  @Put(':id/result')
  report(@Param('id', ParseIntPipe) id: number, @Body() body: ResultDto) {
    return this.incidents.report(id, body);
  }
}

/** For Prometheus, which does not sign in. */
@Controller('api/metrics')
export class MetricsController {
  @Get()
  @Header('content-type', register.contentType)
  metrics(): Promise<string> {
    return register.metrics();
  }
}
