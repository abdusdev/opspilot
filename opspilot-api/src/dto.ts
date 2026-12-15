/** Request bodies. Field names follow contracts/incident_state.json. */
import { Type } from 'class-transformer';
import {
  IsArray,
  IsDefined,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { RESULT_FROM } from './status';

/** A string that must be there and not be empty. */
const Text = (): PropertyDecorator => (target, key) => {
  IsString()(target, key as string);
  IsNotEmpty()(target, key as string);
};

/** A required object, checked field by field. */
const Part =
  (type: new () => object): PropertyDecorator =>
  (target, key) => {
    IsDefined()(target, key as string);
    ValidateNested()(target, key as string);
    Type(() => type)(target, key);
  };

export class SignalDto {
  @Text() service!: string;
  @IsNumber() anomaly_score!: number;
  @IsISO8601() window_start!: string;
}

export class MlHintDto {
  @Text() label!: string;
  @IsNumber() probability!: number;
}

export class CreateIncidentDto {
  @Part(SignalDto) signal!: SignalDto;
  @Part(MlHintDto) ml_hint!: MlHintDto;
}

export class StepDto {
  @Text() agent!: string;
  @Text() message!: string;
}

export class EvidenceDto {
  @Text() id!: string;
  @Text() tool!: string;
  @Text() summary!: string;
}

export class TriageDto {
  @Text() service!: string;
  @Text() severity!: string;
  @Text() type!: string;
}

export class RootCauseDto {
  @Text() component!: string;
  @Text() explanation!: string;
  @IsArray() @IsString({ each: true }) evidence_ids!: string[];
  @Text() confidence!: string;
}

export class FindingsDto {
  @IsOptional() @ValidateNested() @Type(() => TriageDto) triage?: TriageDto;
  @IsOptional() @ValidateNested() @Type(() => RootCauseDto) root_cause?: RootCauseDto;
}

export class ProposalDto {
  @Text() action!: string;
  @IsString() target!: string;
  @Text() reason!: string;
  @Text() risk!: string;
  @Text() idempotency_key!: string;
  /** set_config says which setting and which value. */
  @ValidateIf((body: ProposalDto) => body.action === 'set_config') @Text() key?: string;
  @ValidateIf((body: ProposalDto) => body.action === 'set_config') @Text() value?: string;
}

export class ResultDto {
  @IsIn(Object.keys(RESULT_FROM)) status!: keyof typeof RESULT_FROM;
  @IsOptional() @IsObject() verification?: { checked_at: string; summary: string } | null;
}

export class AskDto {
  @Text() @MaxLength(500) question!: string;
}

export class RejectDto {
  @Text() @MaxLength(1000) reason!: string;
}
