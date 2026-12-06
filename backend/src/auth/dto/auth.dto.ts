import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class SocialTokenDto {
  @ApiProperty({ description: 'Provider ID token (Google/Apple) or Access token (Kakao)' })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiPropertyOptional({ description: 'Optional display nickname override on first sign-up' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  nickname?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class DevLoginDto {
  @ApiProperty({ example: 'user-a' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  identifier: string;

  @ApiPropertyOptional({ example: '민수' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  nickname?: string;
}
