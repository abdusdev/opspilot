import { BadRequestException, Injectable, NotFoundException, PipeTransform } from '@nestjs/common';

/** The largest number the database's `serial` column can hold. */
const LARGEST_ID = 2_147_483_647;

/** The `:id` in a path. A number no incident can have is "no such incident", not a database error. */
@Injectable()
export class IncidentIdPipe implements PipeTransform<string, number> {
  transform(value: string): number {
    if (!/^\d+$/.test(value)) throw new BadRequestException('The incident id must be a whole number.');
    const id = Number(value);
    if (id < 1 || id > LARGEST_ID) throw new NotFoundException('No such incident.');
    return id;
  }
}
