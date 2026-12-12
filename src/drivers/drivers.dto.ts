import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { LANGUAGES, Language } from '../common/language';
import { PageQueryDto } from '../common/pagination';
import { NormalizeText } from '../common/text';
import { IsIsoDate, IsStrongPassword } from '../common/validators';

export class CreateDriverDto {
  @ApiProperty({ example: 'Abdul Karim', maxLength: 200 })
  @NormalizeText()
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
  full_name!: string;

  @ApiPropertyOptional({ example: 'আবদুল করিম', maxLength: 200 })
  @NormalizeText()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  full_name_bn?: string;

  @ApiProperty({ example: 'abdul.karim@dhaka-movers.example' })
  @NormalizeText()
  @IsNotEmpty()
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: '+8801711000001' })
  @NormalizeText()
  @IsNotEmpty()
  @Matches(/^\+?[0-9]{7,15}$/)
  phone!: string;

  @ApiProperty({ example: 'DK-0123456789', maxLength: 40 })
  @NormalizeText()
  @IsNotEmpty()
  @Matches(/^[A-Z0-9-]{4,40}$/)
  licence_number!: string;

  @ApiProperty({ example: '2027-06-30', format: 'date' })
  @IsNotEmpty()
  @IsIsoDate()
  licence_expires_on!: string;

  @ApiPropertyOptional({ enum: LANGUAGES, default: 'en' })
  @IsOptional()
  @IsIn(LANGUAGES)
  preferred_language?: Language;

  @ApiPropertyOptional({
    description: 'Gives the driver a mobile app sign-in with this email. At least 8 characters, not a common password.',
    example: 'a-long-pass-phrase',
  })
  @IsOptional()
  @IsString()
  @IsStrongPassword()
  @MaxLength(200)
  password?: string;
}

export class UpdateDriverDto extends PartialType(OmitType(CreateDriverDto, ['password'] as const)) {}

export class ListDriversQuery extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search English or Bangla name, or licence number', example: 'করিম' })
  @NormalizeText()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: LANGUAGES })
  @IsOptional()
  @IsIn(LANGUAGES)
  preferred_language?: Language;
}
