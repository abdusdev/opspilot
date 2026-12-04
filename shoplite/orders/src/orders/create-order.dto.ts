import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsInt, Max, Min, ValidateNested } from 'class-validator';

const QUANTITY = 'quantity must be a whole number from 1 to 99';

export class OrderLineDto {
  @IsInt({ message: 'productId must be a product number' })
  @Min(1, { message: 'productId must be a product number' })
  @Max(2_147_483_647, { message: 'productId must be a product number' })
  productId!: number;

  @IsInt({ message: QUANTITY })
  @Min(1, { message: QUANTITY })
  @Max(99, { message: QUANTITY })
  quantity!: number;
}

/** What the shopper wants. Prices are never accepted from outside. */
export class CreateOrderDto {
  @IsArray({ message: 'items must be a list' })
  @ArrayMinSize(1, { message: 'Your cart is empty' })
  @ArrayMaxSize(50, { message: 'An order can have at most 50 different products' })
  @ArrayUnique((line: OrderLineDto) => line?.productId, { message: 'Each product can appear only once' })
  @ValidateNested({ each: true, message: 'Each item needs a productId and a quantity' })
  @Type(() => OrderLineDto)
  items!: OrderLineDto[];
}
