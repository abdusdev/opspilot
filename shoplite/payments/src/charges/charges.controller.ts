import { Body, Controller, Post } from '@nestjs/common';
import { ChargeDto } from './charge.dto';
import { Charge, ChargesService } from './charges.service';

@Controller('charges')
export class ChargesController {
  constructor(private readonly charges: ChargesService) {}

  /** A decline is a normal outcome, so it is reported in the body rather than as an error. */
  @Post()
  create(@Body() body: ChargeDto): Promise<Charge> {
    return this.charges.charge(body);
  }
}
