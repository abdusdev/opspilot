import { IsInt, Matches, Max, Min } from 'class-validator';

export class ChargeDto {
  @IsInt()
  @Min(1)
  orderId!: number;

  @IsInt()
  @Min(1)
  @Max(10_000_000)
  amountCents!: number;

  /** The same key means the same payment, however many times it is sent. */
  @Matches(/^[A-Za-z0-9_-]{8,100}$/, {
    message: 'idempotencyKey must be 8 to 100 letters, digits, hyphens or underscores',
  })
  idempotencyKey!: string;
}
