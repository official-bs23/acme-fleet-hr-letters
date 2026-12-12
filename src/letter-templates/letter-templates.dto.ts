import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsObject, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { NormalizeText } from '../common/text';

export const LETTER_TYPE_PATTERN = /^[a-z][a-z0-9_]{2,49}$/;

export class CreateLetterTemplateDto {
  @ApiProperty({ example: 'licence-expiry-warning', description: 'Unique per company' })
  @NormalizeText()
  @IsNotEmpty()
  @Matches(/^[a-z0-9][a-z0-9-]{2,49}$/)
  code!: string;

  @ApiProperty({ example: 'licence_expiry_warning' })
  @NormalizeText()
  @IsNotEmpty()
  @Matches(LETTER_TYPE_PATTERN)
  letter_type!: string;

  @ApiProperty({ example: 'Your driving licence expires on {{document.expires_on}}', maxLength: 200 })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  subject_en!: string;

  @ApiProperty({
    example: 'Dear {{driver.full_name}}, your licence expires on {{document.expires_on}}.',
    maxLength: 5000,
  })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(5000)
  body_en!: string;

  @ApiProperty({ example: 'আপনার ড্রাইভিং লাইসেন্সের মেয়াদ {{document.expires_on}} তারিখে শেষ হবে', maxLength: 200 })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  subject_bn!: string;

  @ApiProperty({
    example: 'প্রিয় {{driver.full_name}}, আপনার লাইসেন্সের মেয়াদ {{document.expires_on}} তারিখে শেষ হবে।',
    maxLength: 5000,
  })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(5000)
  body_bn!: string;
}

export class UpdateLetterTemplateDto extends PartialType(OmitType(CreateLetterTemplateDto, ['code'] as const)) {}

export class SampleValuesDto {
  @ApiPropertyOptional({ example: 'Abdul Karim' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  'driver.full_name'?: string;

  @ApiPropertyOptional({ example: 'DK-0123456789' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  'driver.licence_number'?: string;

  @ApiPropertyOptional({ example: 'DHAKA-METRO-TA-11-2345' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  'truck.registration_number'?: string;

  @ApiPropertyOptional({ example: '2026-12-13', description: 'A YYYY-MM-DD date, formatted per language' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  'document.expires_on'?: string;
}

export class PreviewTemplateDto {
  @ApiPropertyOptional({ type: SampleValuesDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SampleValuesDto)
  values?: SampleValuesDto;
}

export class ListTemplatesQuery extends PageQueryDto {}
