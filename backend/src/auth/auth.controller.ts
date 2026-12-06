import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { DevLoginDto, RefreshTokenDto, SocialTokenDto } from './dto/auth.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('social/google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Google 소셜 로그인' })
  loginWithGoogle(@Body() dto: SocialTokenDto) {
    return this.authService.loginWithGoogle(dto.token, dto.nickname);
  }

  @Post('social/kakao')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kakao 소셜 로그인' })
  loginWithKakao(@Body() dto: SocialTokenDto) {
    return this.authService.loginWithKakao(dto.token, dto.nickname);
  }

  @Post('social/apple')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Apple 소셜 로그인' })
  loginWithApple(@Body() dto: SocialTokenDto) {
    return this.authService.loginWithApple(dto.token, dto.nickname);
  }

  @Post('dev-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '로컬 개발/테스트용 로그인 (production 비활성화)' })
  devLogin(@Body() dto: DevLoginDto) {
    return this.authService.devLogin(dto.identifier, dto.nickname);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Access/Refresh 토큰 재발급' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '로그아웃 (Refresh 토큰 폐기)' })
  logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }
}
